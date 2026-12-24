// The fake fetch is imported first, before ./auth and ./client.
import { callsTo, jsonResponse, resetFetchMock, route } from '../testing/fetchMock';
import { waitFor } from '@testing-library/react-native';
import { refreshSession, signIn, signInWithCode, signOut } from './auth';
import { api, authorizedFetch } from './client';
import { ServerUnavailableError } from './errors';
import { getAccessToken, getRefreshToken } from './session';
import { REQUEST_MS } from './timeLimit';

const REFRESH_KEY = 'expenseflow.refreshToken';
const TOKEN = 'POST /api/v1/auth/token';
const REFRESH = 'POST /api/v1/auth/refresh';
const REVOKE = 'POST /api/v1/auth/revoke';
const PROJECTS = 'GET /api/v1/lookups/projects';

// expo-secure-store is replaced by a map in memory; jest.mock requires the "mock" prefix.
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
const unauthorized = () => jsonResponse({ title: 'Sign in again.', status: 401 }, 401);

/** Signs in the way the real app does: POST /auth/token → the tokens go to their stores. */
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
  await signOut(); // the session of the previous test (its revocation in the background)
  await resetFetchMock();
  mockStore.clear();
});

describe('signing in', () => {
  it('the access token stays in memory, the refresh token in the storage; the email is trimmed', async () => {
    route(TOKEN, (_request, body) => {
      expect(body).toEqual({ email: 'jonas@imone.lt', password: 'bandymo-slaptazodis' });
      return tokens('A1', 'R1');
    });

    await signIn('  jonas@imone.lt ', 'bandymo-slaptazodis');

    expect(getAccessToken()).toBe('A1');
    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
    expect([...mockStore.values()]).not.toContain('A1'); // the access token is not in the store
  });

  it("wrong password: shows the server's message and saves no tokens", async () => {
    route(TOKEN, () => jsonResponse({ title: 'Wrong email or password.', status: 401 }, 401));

    await expect(signIn('jonas@imone.lt', 'blogas')).rejects.toMatchObject({
      status: 401,
      message: 'Wrong email or password.',
    });
    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
  });
});

describe('signing in with the company account', () => {
  const CODE = 'POST /api/v1/auth/company/token';
  const ME = 'GET /api/v1/auth/me';

  it('the code becomes tokens, and the server says whose account it is', async () => {
    route(CODE, (_request, body) => {
      expect(body).toEqual({ code: 'C1', secret: 'S1' });
      return tokens('A1', 'R1');
    });
    route(ME, (request) => {
      expect(request.headers.get('Authorization')).toBe('Bearer A1');
      return jsonResponse({ email: 'jonas@imone.lt' });
    });
    const onAccepted = jest.fn();

    await signInWithCode('C1', 'S1', onAccepted);

    expect(onAccepted).toHaveBeenCalledWith('jonas@imone.lt');
    expect(getAccessToken()).toBe('A1');
  });

  it('the server does not say whose it is: nobody is signed in, and the token is revoked', async () => {
    route(CODE, () => tokens('A1', 'R1'));
    route(ME, () => jsonResponse({ title: 'Error', status: 500 }, 500));
    route(REVOKE, () => new Response(null, { status: 204 }));

    await expect(signInWithCode('C1', 'S1', jest.fn())).rejects.toMatchObject({ status: 500 });

    expect(getAccessToken()).toBeNull();
    await waitFor(() => expect(callsTo(REVOKE)).toHaveLength(1));
  });
});

describe('token renewal (rotation)', () => {
  it('three requests at once with an expired token: one renewal, and all are repeated', async () => {
    await signInAs('A1', 'R1');
    route(PROJECTS, (request) => (request.headers.get('Authorization') === 'Bearer A2' ? jsonResponse([]) : unauthorized()));
    route(REFRESH, (_request, body) => {
      expect(body).toEqual({ refreshToken: 'R1' });
      return tokens('A2', 'R2');
    });

    const results = await Promise.all([api.GET('/api/v1/lookups/projects'), api.GET('/api/v1/lookups/projects'), api.GET('/api/v1/lookups/projects')]);

    expect(results.map((r) => r.response.status)).toEqual([200, 200, 200]);
    // To the server, a second refresh with a used token would look like theft, and it would revoke every session.
    expect(callsTo(REFRESH)).toHaveLength(1);
    expect(getAccessToken()).toBe('A2');
    expect(mockStore.get(REFRESH_KEY)).toBe('R2');
  });

  it('a late 401 after a renewal is repeated with the new token, without another renewal', async () => {
    await signInAs('A1', 'R1');
    const lateAnswer = deferred<Response>();
    let firstRequest = true;
    route(PROJECTS, (request) => {
      if (request.headers.get('Authorization') === 'Bearer A2') return jsonResponse([]);
      // The first request (with A1) is answered only after the refresh, the second one at once.
      if (firstRequest) {
        firstRequest = false;
        return lateAnswer.promise;
      }
      return unauthorized();
    });
    route(REFRESH, () => tokens('A2', 'R2'));

    const slow = api.GET('/api/v1/lookups/projects');
    await waitFor(() => expect(callsTo(PROJECTS)).toHaveLength(1));
    const fast = await api.GET('/api/v1/lookups/projects'); // 401 → refresh → 200
    expect(fast.response.status).toBe(200);

    lateAnswer.resolve(unauthorized());
    expect((await slow).response.status).toBe(200);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it("a response of Expo's fetch (not of the Response class): the data arrives, and a 401 is repeated with the new token", async () => {
    // Expo's global fetch (expo/fetch) returns a response of its own class, and the openapi-fetch middleware used to reject it.
    const expoLike = (body: unknown, status = 200) => {
      const real = jsonResponse(body, status);
      return { status: real.status, ok: real.ok, headers: real.headers, json: () => real.json(), text: () => real.text() } as unknown as Response;
    };
    await signInAs('A1', 'R1');
    route(PROJECTS, (request) =>
      request.headers.get('Authorization') === 'Bearer A2' ? expoLike([{ id: 1 }]) : expoLike({ title: 'Sign in again.' }, 401),
    );
    route(REFRESH, () => tokens('A2', 'R2'));

    const { data, response } = await api.GET('/api/v1/lookups/projects');

    expect(response.status).toBe(200);
    expect(data).toEqual([{ id: 1 }]);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it('refreshSession() called twice at once sends one request', async () => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => tokens('A2', 'R2'));

    const results = await Promise.all([refreshSession(), refreshSession()]);

    expect(results).toEqual(['ok', 'ok']);
    expect(callsTo(REFRESH)).toHaveLength(1);
  });

  it('no token in the storage: "signedOut" without asking the server', async () => {
    expect(await refreshSession()).toBe('signedOut');
    expect(callsTo(REFRESH)).toHaveLength(0);
  });

  it.each([400, 401])('the server refuses the refresh token (%i): the session is cleared', async (status) => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => jsonResponse({ title: 'Your session has ended. Sign in again.', status }, status));

    expect(await refreshSession()).toBe('signedOut');

    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it.each([429, 500, 502, 503])('the server answers %i: the token stays and the person is not signed out', async (status) => {
    await signInAs('A1', 'R1');
    route(PROJECTS, () => unauthorized());
    route(REFRESH, () => jsonResponse({ title: 'Error.', status }, status));

    // The message must say that the server cannot be reached, not that the session has ended.
    await expect(api.GET('/api/v1/lookups/projects')).rejects.toBeInstanceOf(ServerUnavailableError);

    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
    expect(getAccessToken()).toBe('A1');
  });

  it('no connection while renewing: "unavailable", the token stays', async () => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => {
      throw new TypeError('Network request failed');
    });

    expect(await refreshSession()).toBe('unavailable');
    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
  });

  it('the server does not answer while renewing: after a while "unavailable", so nothing waits for it forever', async () => {
    await signInAs('A1', 'R1');
    route(REFRESH, () => new Promise(() => undefined));
    jest.useFakeTimers();
    try {
      const pending = refreshSession();
      await jest.advanceTimersByTimeAsync(REQUEST_MS);
      expect(await pending).toBe('unavailable');
    } finally {
      jest.useRealTimers();
    }
    expect(mockStore.get(REFRESH_KEY)).toBe('R1');
  });

  it('receipt upload (authorizedFetch): 401 → renewal → repeated with the new token', async () => {
    await signInAs('A1', 'R1');
    const upload = 'POST /api/v1/expenses/7/receipts';
    route(upload, (request) =>
      request.headers.get('Authorization') === 'Bearer A2' ? jsonResponse({ id: 1 }, 201) : unauthorized(),
    );
    route(REFRESH, () => tokens('A2', 'R2'));

    const form = new FormData();
    form.append('recognitionStatus', 'Failed');
    const response = await authorizedFetch('/api/v1/expenses/7/receipts', { method: 'POST', body: form });

    expect(response.status).toBe(201);
    expect(callsTo(upload).map((call) => call.authorization)).toEqual(['Bearer A1', 'Bearer A2']);
  });
});

describe('atsijungimas', () => {
  it('the token is removed from the phone and cancelled on the server', async () => {
    await signInAs('A1', 'R1');
    route(REVOKE, () => new Response(null, { status: 204 }));

    await signOut();

    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
    // The token is revoked in the background, so wait until the request leaves.
    await waitFor(() => expect(callsTo(REVOKE)).toHaveLength(1));
    expect(callsTo(REVOKE)[0]?.body).toEqual({ refreshToken: 'R1' });
  });

  it('signing out works without the internet too (the token is already gone from the phone)', async () => {
    await signInAs('A1', 'R1');
    route(REVOKE, () => {
      throw new TypeError('Network request failed');
    });

    await expect(signOut()).resolves.toBeUndefined();

    expect(await getRefreshToken()).toBeNull();
    await waitFor(() => expect(callsTo(REVOKE)).toHaveLength(1));
  });

  it('a renewal that ends after signing out does not bring the session back, and the new token is cancelled', async () => {
    await signInAs('A1', 'R1');
    const gate = deferred<Response>();
    route(REFRESH, () => gate.promise);
    route(REVOKE, () => new Response(null, { status: 204 }));

    const pending = refreshSession();
    await waitFor(() => expect(callsTo(REFRESH)).toHaveLength(1));
    await signOut(); // the user signs out before the server has answered
    gate.resolve(tokens('A2', 'R2'));

    expect(await pending).toBe('signedOut');
    expect(getAccessToken()).toBeNull();
    expect(mockStore.size).toBe(0);
    // The server has already issued R2, so it is revoked and does not stay valid for 14 days with no owner.
    await waitFor(() => expect(callsTo(REVOKE).map((call) => call.body)).toContainEqual({ refreshToken: 'R2' }));
  });
});
