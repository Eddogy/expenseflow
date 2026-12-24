import createClient from 'openapi-fetch';

import { currentLanguage, t } from '@/i18n';
import { ApiError, NetworkError, toApiError } from './errors';
import { reach } from './reach';
import type { paths } from './schema';
import { forServer } from './serverAddress';
import { clearTokens, getRefreshToken, saveTokens, sessionGeneration } from './session';
import { REQUEST_MS, timeLimit } from './timeLimit';

// A separate client without the Bearer token, so that a refresh does not call itself. It has a time limit too:
// every other request waits for the refresh, so one that hangs would stop the whole app.
const authApi = forServer((baseUrl) =>
  createClient<paths>({
    baseUrl,
    fetch: async (request) => {
      request.headers.set('Accept-Language', currentLanguage()); // the server explains errors in this language
      const limit = timeLimit(REQUEST_MS, request.signal);
      try {
        return await reach(request, { signal: limit.signal });
      } finally {
        limit.clear();
      }
    },
  }),
);

/** The app does not wait longer than this for the revocation: signing out must not hang without internet. */
const REVOKE_TIMEOUT_MS = 5_000;

/**
 * The result of a refresh:
 * - `ok` – the new pair of tokens is saved;
 * - `signedOut` – there is no session (no token, the server rejected it, or the user has just signed out);
 * - `unavailable` – a temporary problem (no connection, 429, 5xx): the token is kept and we try later.
 */
export type RefreshResult = 'ok' | 'signedOut' | 'unavailable';

let refreshing: Promise<RefreshResult> | null = null;

/** `onAccepted` runs when the server has accepted the password, before the app shows the first screen. */
export async function signIn(email: string, password: string, onAccepted?: () => void): Promise<void> {
  // If the server cannot be reached, the user sees a connection error, not an "unexpected" one.
  const result = await authApi()
    .POST('/api/v1/auth/token', { body: { email: email.trim(), password } })
    .catch(() => null);
  if (!result) throw new NetworkError();
  const { data, error, response } = result;
  if (!response.ok || !data) {
    const failure = toApiError(response, error);
    // A 401 while signing in means a wrong email or password, not an ended session, so the text differs from other requests.
    throw failure.status === 401 ? new ApiError(401, t('Wrong email or password.')) : failure;
  }
  onAccepted?.();
  await saveTokens(data);
}

/**
 * The code the browser has brought from the company account is changed into tokens.
 * Nobody typed an email here, so the server is asked whose account it is, and `onAccepted` gets the answer.
 */
export async function signInWithCode(code: string, secret: string, onAccepted: (email: string) => void): Promise<void> {
  const result = await authApi()
    .POST('/api/v1/auth/company/token', { body: { code, secret } })
    .catch(() => null);
  if (!result) throw new NetworkError();
  if (!result.data) throw toApiError(result.response, result.error);

  const me = await authApi()
    .GET('/api/v1/auth/me', { headers: { Authorization: `Bearer ${result.data.accessToken}` } })
    .catch(() => null);
  if (!me?.data) {
    revokeInBackground(result.data.refreshToken);
    throw me ? toApiError(me.response, me.error) : new NetworkError();
  }
  onAccepted(me.data.email);
  await saveTokens(result.data);
}

/**
 * A new pair of tokens for the refresh token. Requests made at the same time wait for the same refresh:
 * to the server, a second one with a used token would look like theft, and it would revoke every session.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (refreshing) return refreshing;
  const current = refreshOnce(sessionGeneration()).finally(() => {
    // A new refresh may have started after signing out, and it must not be cleared.
    if (refreshing === current) refreshing = null;
  });
  refreshing = current;
  return current;
}

async function refreshOnce(startedAt: number): Promise<RefreshResult> {
  // A token that cannot be read (e.g. the Keystore key has changed) is the same as no token: the user signs in again.
  const refreshToken = await getRefreshToken().catch(() => null);
  if (!refreshToken) return 'signedOut';

  const result = await authApi().POST('/api/v1/auth/refresh', { body: { refreshToken } }).catch(() => null);
  // No connection (fetch failed): the token is kept, and we try again when the internet is back.
  if (!result) return 'unavailable';
  const { data, response } = result;

  if (response.ok && data) {
    if (await saveTokens(data, startedAt)) return 'ok';
    // The user signed out while we were waiting: the new token is not saved and is revoked on the server.
    revokeInBackground(data.refreshToken);
    return 'signedOut';
  }
  if (response.status === 400 || response.status === 401) {
    // Only these answers mean that the token is no longer valid (expired, revoked or used).
    if (startedAt === sessionGeneration()) await clearTokens();
    return 'signedOut';
  }
  // 429, 5xx and the like are temporary server problems: a valid token is kept and the user stays signed in.
  return 'unavailable';
}

/**
 * Signing out: first the phone is cleared (the screen changes at once), then the token is revoked on the server
 * in the background, so nobody waits when there is no internet.
 */
export async function signOut(): Promise<void> {
  refreshing = null;
  const refreshToken = await clearTokens();
  if (refreshToken) revokeInBackground(refreshToken);
}

function revokeInBackground(refreshToken: string): void {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REVOKE_TIMEOUT_MS);
  void authApi()
    .POST('/api/v1/auth/revoke', { body: { refreshToken }, signal: controller.signal })
    // It failed, but the phone no longer has the token, and on the server it expires by itself (14 days).
    .catch(() => undefined)
    .finally(() => clearTimeout(timer));
}
