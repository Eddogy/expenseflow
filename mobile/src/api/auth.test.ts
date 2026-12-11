// Netikras fetch importuojamas pirmas – anksčiau nei ./auth ir ./client.
import { callsTo, jsonResponse, resetFetchMock, route } from '../testing/fetchMock';
import { waitFor } from '@testing-library/react-native';
import { refreshSession, signIn, signOut } from './auth';
import { api, authorizedFetch } from './client';
import { ServerUnavailableError } from './errors';
import { getAccessToken, getRefreshToken } from './session';

const REFRESH_KEY = 'expenseflow.refreshToken';
const TOKEN = 'POST /api/v1/auth/token';
const REFRESH = 'POST /api/v1/auth/refresh';
const REVOKE = 'POST /api/v1/auth/revoke';
const PROJECTS = 'GET /api/v1/lookups/projects';

// expo-secure-store pakeičiamas žemėlapiu atmintyje; „mock“ priešdėlio reikalauja jest.mock.
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockStore.delete(key);
  },
}));

const tokens = (accessToken: string, refreshToken: string) => jsonResponse({ accessToken, refreshToken, expiresIn: 900 });
const unauthorized = () => jsonResponse({ title: 'Prisijunkite iš naujo.', status: 401 }, 401);

/** Prisijungiama kaip tikroje programėlėje: POST /auth/token → žetonai saugyklose. */
async function signInAs(accessToken: string, refreshToken: string) {
  route(TOKEN, () => tokens(accessToken, refreshToken));
  await signIn('jonas@imone.lt', 'bandymo-slaptazodis');
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  await signOut(); // ankstesnio bandymo sesija (jos atšaukimas fone)
  await resetFetchMock();
  mockStore.clear();
});

describe('prisijungimas', () => {
  it('prieigos žetonas – atmintyje, atnaujinimo – saugykloje; el. paštas apkarpomas', async () => {
    route(TOKEN, (_request, body) => {
      expect(body).toEqual({ email: 'jonas@imone.lt', password: 'bandymo-slaptazodis' });
      return tokens('A1', 'R1');
    });

    await signIn('  jonas@imone.lt ', 'bandymo-slaptazodis');

    expect(getAccessToken()).toBe('A1');
    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
    expect([...mockStore.values()]).not.toContain('A1'); // prieigos žetono saugykloje nėra
  });

  it('neteisingas slaptažodis – serverio pranešimas, žetonai neišsaugomi', async () => {
    route(TOKEN, () => jsonResponse({ title: 'Neteisingas el. paštas arba slaptažodis.', status: 401 }, 401));

    await expect(signIn('jonas@imone.lt', 'blogas')).rejects.toMatchObject({
      status: 401,
      message: 'Neteisingas el. paštas arba slaptažodis.',
    });
    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
  });
});

describe('žetono atnaujinimas (rotacija)', () => {
  it('trys lygiagrečios užklausos su pasibaigusiu žetonu – vienas atnaujinimas, visos pakartojamos', async () => {
    await signInAs('A1', 'R1');
    route(PROJECTS, (request) => (request.headers.get('Authorization') === 'Bearer A2' ? jsonResponse([]) : unauthorized()));
    route(REFRESH, (_request, body) => {
      expect(body).toEqual({ refreshToken: 'R1' });
      return tokens('A2', 'R2');
    });

    const results = await Promise.all([api.GET('/api/v1/lookups/projects'), api.GET('/api/v1/lookups/projects'), api.GET('/api/v1/lookups/projects')]);

    expect(results.map((r) => r.response.status)).toEqual([200, 200, 200]);
    // Antras atnaujinimas su jau panaudotu žetonu serveriui atrodytų kaip vagystė ir atšauktų visas sesijas.
    expect(callsTo(REFRESH)).toHaveLength(1);
    expect(getAccessToken()).toBe('A2');
    expect(mockStore.get(REFRESH_KEY)).toBe('R2');
  });

  it('vėlyvas 401 po atnaujinimo kartojamas su nauju žetonu be naujo atnaujinimo', async () => {
    await signInAs('A1', 'R1');
    const lateAnswer = deferred<Response>();
    let firstRequest = true;
    route(PROJECTS, (request) => {
      if (request.headers.get('Authorization') === 'Bearer A2') return jsonResponse([]);
      // Pirma užklausa (su A1) gauna atsakymą tik po atnaujinimo, antroji – iškart.
      if (firstRequest) {
        firstRequest = false;
        return lateAnswer.promise;
      }
      return unauthorized();
    });
    route(REFRESH, () => tokens('A2', 'R2'));

    const slow = api.GET('/api/v1/lookups/projects');
    await waitFor(() => expect(callsTo(PROJECTS)).toHaveLength(1));
    const fast = await api.GET('/api/v1/lookups/projects'); // 401 → atnaujinimas → 200
    expect(fast.response.status).toBe(200);

    lateAnswer.resolve(unauthorized());
    expect((await slow).response.status).toBe(200);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it('Expo fetch atsakymas (ne Response klasės) – duomenys gaunami, 401 kartojamas su nauju žetonu', async () => {
    // Expo SDK 57 globalus fetch (expo/fetch) grąžina savo klasės atsakymą; openapi-fetch middleware tokį atmesdavo.
    const expoLike = (body: unknown, status = 200) => {
      const real = jsonResponse(body, status);
      return { status: real.status, ok: real.ok, headers: real.headers, json: () => real.json(), text: () => real.text() } as unknown as Response;
    };
    await signInAs('A1', 'R1');
    route(PROJECTS, (request) =>
      request.headers.get('Authorization') === 'Bearer A2' ? expoLike([{ id: 1 }]) : expoLike({ title: 'Prisijunkite iš naujo.' }, 401),
    );
    route(REFRESH, () => tokens('A2', 'R2'));

    const { data, response } = await api.GET('/api/v1/lookups/projects');

    expect(response.status).toBe(200);
    expect(data).toEqual([{ id: 1 }]);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it('refreshSession() kviečiamas du kartus vienu metu – viena užklausa serveriui', async () => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => tokens('A2', 'R2'));

    const results = await Promise.all([refreshSession(), refreshSession()]);

    expect(results).toEqual(['ok', 'ok']);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it('žetono saugykloje nėra – „signedOut“ be užklausos serveriui', async () => {
    expect(await refreshSession()).toBe('signedOut');
    expect(callsTo(REFRESH)).toHaveLength(0);
  });

  it.each([400, 401])('serveris atmeta atnaujinimo žetoną (%i) – sesija išvaloma', async (status) => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => jsonResponse({ title: 'Sesija baigėsi – prisijunkite iš naujo.', status }, status));

    expect(await refreshSession()).toBe('signedOut');

    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it.each([429, 500, 502, 503])('serveris atsako %i – žetonas paliekamas, naudotojas neišmetamas', async (status) => {
    await signInAs('A1', 'R1');
    route(PROJECTS, () => unauthorized());
    route(REFRESH, () => jsonResponse({ title: 'Klaida.', status }, status));

    // Užklausa pranešime „Serveris nepasiekiamas“, o ne „Sesija baigėsi“.
    await expect(api.GET('/api/v1/lookups/projects')).rejects.toBeInstanceOf(ServerUnavailableError);

    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
    expect(getAccessToken()).toBe('A1');
  });

  it('nėra ryšio atnaujinant – „unavailable“, žetonas paliekamas', async () => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => {
      throw new TypeError('Network request failed');
    });

    expect(await refreshSession()).toBe('unavailable');
    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
  });

  it('čekio įkėlimas (authorizedFetch): 401 → atnaujinimas → pakartojimas su nauju žetonu', async () => {
    await signInAs('A1', 'R1');
    const upload = 'POST /api/v1/expenses/7/receipts';
    route(upload, (request) =>
      request.headers.get('Authorization') === 'Bearer A2' ? jsonResponse({ id: 1 }, 201) : unauthorized(),
    );
    route(REFRESH, () => tokens('A2', 'R2'));

    const form = new FormData();
    form.append('recognitionStatus', 'Nepavyko');
    const response = await authorizedFetch('/api/v1/expenses/7/receipts', { method: 'POST', body: form });

    expect(response.status).toBe(201);
    expect(callsTo(upload).map((call) => call.authorization)).toEqual(['Bearer A1', 'Bearer A2']);
  });
});

describe('atsijungimas', () => {
  it('žetonas išvalomas telefone ir atšaukiamas serveryje', async () => {
    await signInAs('A1', 'R1');
    route(REVOKE, () => new Response(null, { status: 204 }));

    await signOut();

    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
    // Atšaukimas vyksta fone – palaukiame, kol užklausa išeis.
    await waitFor(() => expect(callsTo(REVOKE)).toHaveLength(1));
    expect(callsTo(REVOKE)[0]?.body).toEqual({ refreshToken: 'R1' });
  });

  it('be interneto atsijungimas vis tiek pavyksta (žetonas telefone jau ištrintas)', async () => {
    await signInAs('A1', 'R1');
    route(REVOKE, () => {
      throw new TypeError('Network request failed');
    });

    await expect(signOut()).resolves.toBeUndefined();

    expect(await getRefreshToken()).toBeNull();
    await waitFor(() => expect(callsTo(REVOKE)).toHaveLength(1));
  });

  it('atnaujinimas, kuris baigėsi jau atsijungus, sesijos neprikelia ir naujas žetonas atšaukiamas', async () => {
    await signInAs('A1', 'R1');
    const gate = deferred<Response>();
    route(REFRESH, () => gate.promise);
    route(REVOKE, () => new Response(null, { status: 204 }));

    const pending = refreshSession();
    await waitFor(() => expect(callsTo(REFRESH)).toHaveLength(1));
    await signOut(); // naudotojas atsijungia, kol serveris dar nepasakė atsakymo
    gate.resolve(tokens('A2', 'R2'));

    expect(await pending).toBe('signedOut');
    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
    // Serveris jau išdavė R2 – jis atšaukiamas, kad neliktų „našlaičio“ 14 dienų.
    await waitFor(() => expect(callsTo(REVOKE).map((call) => call.body)).toContainEqual({ refreshToken: 'R2' }));
  });
});
