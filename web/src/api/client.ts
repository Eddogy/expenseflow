import createClient, { type Middleware } from 'openapi-fetch';
import { toApiError } from './errors.ts';
import type { paths } from './schema';

// API klientas su tipais iš OpenAPI; tas pats adresas kaip svetainės, todėl CORS nereikia.

/** Slapuko reikšmė. XSRF-TOKEN sąmoningai ne HttpOnly – jį skaito svetainė (prisijungimo slapukas – HttpOnly). */
export function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : undefined;
}

// Šie metodai nieko nekeičia, todėl CSRF žetono jiems nereikia
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

/** CSRF antraštė keičiančioms užklausoms; be jos serveris grąžina 400. */
export function xsrfHeaders(method: string): Record<string, string> {
  if (SAFE_METHODS.has(method.toUpperCase())) return {};
  const token = readCookie('XSRF-TOKEN');
  return token ? { 'X-XSRF-TOKEN': token } : {};
}

const xsrfMiddleware: Middleware = {
  onRequest({ request }) {
    for (const [name, value] of Object.entries(xsrfHeaders(request.method))) {
      request.headers.set(name, value);
    }
    return request;
  },
};

export const api = createClient<paths>({ baseUrl: '', credentials: 'same-origin' });
// 401 reiškia, kad sesija baigėsi; prisijungimo 401 (neteisingas slaptažodis) – ne.
let onSessionExpired: (() => void) | undefined;
export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

const sessionMiddleware: Middleware = {
  onResponse({ response, schemaPath }) {
    if (response.status === 401 && !schemaPath.endsWith('/auth/login') && !schemaPath.endsWith('/auth/me')) onSessionExpired?.();
  },
};

api.use(xsrfMiddleware, sessionMiddleware);

interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Sėkmė → duomenys, klaida → ApiError. */
export async function unwrap<T>(request: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
  if (data === undefined) throw toApiError(response, undefined);
  return data;
}

/** Veiksmams be atsakymo turinio (204 No Content). */
export async function ensureOk(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
}
