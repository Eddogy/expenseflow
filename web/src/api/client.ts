import createClient, { type Middleware } from 'openapi-fetch';
import { currentLanguage } from '../i18n/index.ts';
import { backgroundHeaders } from '../lib/activity.ts';
import { toApiError } from './errors.ts';
import type { paths } from './schema';

// The API client with types from OpenAPI. The address is the same as the website's, so CORS is not needed.

/** The value of a cookie. XSRF-TOKEN is deliberately not HttpOnly, because the website reads it (the sign-in cookie is HttpOnly). */
export function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : undefined;
}

// These methods change nothing, so they need no CSRF token
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

/** The CSRF header for requests that change something; without it the server answers 400. */
export function xsrfHeaders(method: string): Record<string, string> {
  if (SAFE_METHODS.has(method.toUpperCase())) return {};
  const token = readCookie('XSRF-TOKEN');
  return token ? { 'X-XSRF-TOKEN': token } : {};
}

/**
 * Headers of every request. The server answers in the language chosen on the page, not in the browser's own.
 * What the page asks by itself while nobody touches it does not extend the session.
 */
export function requestHeaders(method: string): Record<string, string> {
  return { 'Accept-Language': currentLanguage(), ...backgroundHeaders(), ...xsrfHeaders(method) };
}

const headersMiddleware: Middleware = {
  onRequest({ request }) {
    for (const [name, value] of Object.entries(requestHeaders(request.method))) {
      request.headers.set(name, value);
    }
    return request;
  },
};

/** The website may live in a folder of a server ("/expenseflow/"), and then the API is in the same folder. */
export const apiUrl = (path: string): string => import.meta.env.BASE_URL.replace(/\/$/, '') + path;

export const api = createClient<paths>({ baseUrl: apiUrl(''), credentials: 'same-origin' });

// A 401 means that the session has ended, except for signing in (there it is a wrong password).
let onSessionExpired: (() => void) | undefined;
export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

const sessionMiddleware: Middleware = {
  onResponse({ response, schemaPath }) {
    if (response.status === 401 && !schemaPath.endsWith('/auth/login') && !schemaPath.endsWith('/auth/me')) onSessionExpired?.();
  },
};

api.use(headersMiddleware, sessionMiddleware);

interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Success → data, error → ApiError. */
export async function unwrap<T>(request: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
  if (data === undefined) throw toApiError(response, undefined);
  return data;
}

/** For actions whose answer has no body (204 No Content). */
export async function ensureOk(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
}
