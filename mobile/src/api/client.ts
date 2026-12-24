import createClient from 'openapi-fetch';

import { currentLanguage } from '@/i18n';
import { refreshSession } from './auth';
import { NetworkError, ServerUnavailableError, toApiError } from './errors';
import type { paths } from './schema';
import { forServer, serverAddress } from './serverAddress';
import { getAccessToken } from './session';

// The API client with the Bearer token: after a 401 the token is refreshed and the request is repeated once.

function bearer(): string | null {
  const token = getAccessToken();
  return token ? `Bearer ${token}` : null;
}

/** Right after the start there is no token in memory yet: the first requests wait for it instead of collecting a 401 each. */
async function firstBearer(): Promise<string | null> {
  if (!getAccessToken() && (await refreshSession()) === 'unavailable') throw new ServerUnavailableError();
  return bearer(); // null on the sign-in screen
}

/**
 * After a 401: the Authorization header to repeat the request with (null – do not repeat, the user gets the 401).
 * If another request has already refreshed the token in the meantime, repeat with the current one without a new refresh.
 */
async function authorizationForRetry(sent: string | null): Promise<string | null> {
  const current = bearer();
  if (current && current !== sent) return current;
  const result = await refreshSession();
  // A temporary problem is not an ended session: the user stays signed in and is asked to try later.
  if (result === 'unavailable') throw new ServerUnavailableError();
  return result === 'ok' ? bearer() : null;
}

/**
 * Requests go through this function (the openapi-fetch option `fetch`) and not through middleware: Expo replaces the global
 * fetch with its own, its answer is not of the class `Response`, and middleware checks that and throws on a phone.
 */
async function fetchWithBearer(request: Request): Promise<Response> {
  // A copy for repeating the request: the body of the original can be read only once.
  const copy = request.clone();
  const sent = await firstBearer();
  if (sent) request.headers.set('Authorization', sent);
  const response = await send(request);
  if (response.status !== 401) return response;
  const authorization = await authorizationForRetry(sent);
  if (!authorization) return response;
  copy.headers.set('Authorization', authorization);
  return send(copy);
}

/** fetch rejects only when the request did not reach the server, so this becomes a clear connection error. */
async function send(request: Request): Promise<Response> {
  request.headers.set('Accept-Language', currentLanguage()); // the server explains errors in this language
  const limit = timeLimit(REQUEST_MS, request.signal);
  try {
    return await fetch(request, { signal: limit.signal });
  } catch {
    throw new NetworkError();
  } finally {
    limit.clear();
  }
}

// With a weak signal a request can hang for minutes; the person should rather hear that there is no connection
const REQUEST_MS = 20_000;
const UPLOAD_MS = 60_000;

/** A signal that ends the request after a while, or when the screen no longer needs the answer. */
function timeLimit(ms: number, outer?: AbortSignal | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  if (outer?.aborted) controller.abort();
  outer?.addEventListener('abort', () => controller.abort());
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

const client = forServer((baseUrl) => createClient<paths>({ baseUrl, fetch: fetchWithBearer }));

/** Requests to the server of the company. Read each time, because the person may choose another server while the app is open. */
export const api = {
  get GET() {
    return client().GET;
  },
  get POST() {
    return client().POST;
  },
  get PUT() {
    return client().PUT;
  },
  get DELETE() {
    return client().DELETE;
  },
};

/**
 * The same for a plain fetch (uploading a receipt as multipart/form-data): openapi-fetch does not send file forms
 * the way Expo needs them.
 */
export async function authorizedFetch(path: string, init: RequestInit): Promise<Response> {
  const attempt = async (authorization: string | null) => {
    const headers = new Headers(init.headers);
    headers.set('Accept-Language', currentLanguage());
    if (authorization) headers.set('Authorization', authorization);
    const limit = timeLimit(UPLOAD_MS);
    try {
      return await fetch(`${serverAddress()}${path}`, { ...init, headers, signal: limit.signal });
    } catch {
      throw new NetworkError();
    } finally {
      limit.clear();
    }
  };
  const sent = await firstBearer();
  const response = await attempt(sent);
  if (response.status !== 401) return response;
  const authorization = await authorizationForRetry(sent);
  return authorization ? attempt(authorization) : response;
}

interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Takes the data out of an openapi-fetch answer and throws an `ApiError` when it failed, so that TanStack Query sees it
 * (openapi-fetch itself does not throw, it returns `error`).
 */
export async function unwrap<T>(request: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok || data === undefined) throw toApiError(response, error);
  return data;
}

/** For actions that answer 204 No Content (e.g. deleting): there is no body, only success or failure matters. */
export async function ensureOk(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
}
