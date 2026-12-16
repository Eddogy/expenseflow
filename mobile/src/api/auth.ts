import createClient from 'openapi-fetch';

import { demoRoleFromToken, demoToken, setDemoRole, type DemoRole } from '@/demo/demoMode';

import { ApiError, NetworkError, toApiError } from './errors';
import type { paths } from './schema';
import { apiBaseUrl, clearTokens, getRefreshToken, saveTokens, sessionGeneration } from './session';

// Atskiras klientas be „Bearer“ žetono, kad atnaujinimas nesikviestų pats savęs.
const authApi = createClient<paths>({ baseUrl: apiBaseUrl });

/** Atšaukimo užklausa ilgiau nelaukiama – atsijungimas neturi strigti be interneto. */
const REVOKE_TIMEOUT_MS = 5_000;

/**
 * Atnaujinimo rezultatas:
 * - `ok` – nauja žetonų pora išsaugota;
 * - `signedOut` – sesijos nebėra (žetono nėra, serveris jį atmetė arba naudotojas ką tik atsijungė);
 * - `unavailable` – laikina bėda (nėra ryšio, 429, 5xx): žetonas paliekamas, bandoma vėliau.
 */
export type RefreshResult = 'ok' | 'signedOut' | 'unavailable';

let refreshing: Promise<RefreshResult> | null = null;

export async function signIn(email: string, password: string): Promise<void> {
  // Nepasiekus serverio rodoma ryšio klaida, ne „nenumatyta“.
  const result = await authApi
    .POST('/api/v1/auth/token', { body: { email: email.trim(), password } })
    .catch(() => null);
  if (!result) throw new NetworkError();
  const { data, error, response } = result;
  if (!response.ok || !data) {
    const failure = toApiError(response, error);
    // 401 prisijungiant reiškia blogus duomenis (ne pasibaigusią sesiją), todėl tekstas kitoks nei kitose užklausose.
    throw failure.status === 401 ? new ApiError(401, 'Neteisingas el. paštas arba slaptažodis.') : failure;
  }
  await saveTokens(data);
}

/** Demo prisijungimas be serverio: vietoj tikrų žetonų įsimename „demo:vaidmuo“, kad paleidus iš naujo sesija liktų. */
export async function signInDemo(role: DemoRole): Promise<void> {
  setDemoRole(role);
  await saveTokens({ accessToken: demoToken(role), refreshToken: demoToken(role), expiresIn: 3600 });
}

/**
 * Nauja žetonų pora pagal atnaujinimo žetoną. Kelios užklausos vienu metu laukia to paties atnaujinimo:
 * antras atnaujinimas su jau panaudotu žetonu serveriui atrodytų kaip vagystė ir atšauktų visas sesijas.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (refreshing) return refreshing;
  const current = refreshOnce(sessionGeneration()).finally(() => {
    // Po atsijungimo galėjo prasidėti naujas atnaujinimas – jo nenuvalome.
    if (refreshing === current) refreshing = null;
  });
  refreshing = current;
  return current;
}

async function refreshOnce(startedAt: number): Promise<RefreshResult> {
  // Neperskaitomas žetonas (pvz., pasikeitė Keystore raktas) – tas pats, kas jo nėra: reikia prisijungti iš naujo.
  const refreshToken = await getRefreshToken().catch(() => null);
  if (!refreshToken) return 'signedOut';

  // Demo sesija atkuriama be serverio.
  const demo = demoRoleFromToken(refreshToken);
  if (demo) {
    setDemoRole(demo);
    return (await saveTokens({ accessToken: refreshToken, refreshToken, expiresIn: 3600 }, startedAt)) ? 'ok' : 'signedOut';
  }

  const result = await authApi.POST('/api/v1/auth/refresh', { body: { refreshToken } }).catch(() => null);
  // Nėra ryšio (fetch klaida) – žetono netriname: kai internetas atsiras, bus bandoma vėl.
  if (!result) return 'unavailable';
  const { data, response } = result;

  if (response.ok && data) {
    if (await saveTokens(data, startedAt)) return 'ok';
    // Kol laukėme atsakymo, naudotojas atsijungė: naujo žetono nesaugome ir atšaukiame jį serveryje.
    revokeInBackground(data.refreshToken);
    return 'signedOut';
  }
  if (response.status === 400 || response.status === 401) {
    // Tik šie atsakymai reiškia, kad žetonas nebegalioja (pasibaigė, atšauktas, panaudotas).
    if (startedAt === sessionGeneration()) await clearTokens();
    return 'signedOut';
  }
  // 429, 5xx ir kt. – laikina serverio bėda; galiojančio žetono netriname ir naudotojo neišmetame.
  return 'unavailable';
}

/**
 * Atsijungimas: pirma išvalome telefone (ekranas persijungia iškart), tada fone atšaukiame žetoną serveryje –
 * be interneto naudotojas nelaukia.
 */
export async function signOut(): Promise<void> {
  refreshing = null;
  const refreshToken = await clearTokens();
  // Demo žetono serveris nežino, todėl jo neatšaukiame.
  if (refreshToken && !demoRoleFromToken(refreshToken)) revokeInBackground(refreshToken);
}

function revokeInBackground(refreshToken: string): void {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVOKE_TIMEOUT_MS);
  void authApi
    .POST('/api/v1/auth/revoke', { body: { refreshToken }, signal: controller.signal })
    // Nepavyko – telefone žetono jau nebėra, serveryje jis baigs galioti pats (14 d.).
    .catch(() => undefined)
    .finally(() => clearTimeout(timer));
}
