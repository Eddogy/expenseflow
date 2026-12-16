import createClient from 'openapi-fetch';

import { handleDemoRequest } from '@/demo/demoServer';
import { demoRole } from '@/demo/demoMode';

import { refreshSession } from './auth';
import { NetworkError, ServerUnavailableError, toApiError } from './errors';
import type { paths } from './schema';
import { apiBaseUrl, getAccessToken } from './session';

// API klientas su „Bearer“ žetonu: gavus 401, žetonas atnaujinamas ir užklausa kartojama vieną kartą.

function bearer(): string | null {
  const token = getAccessToken();
  return token ? `Bearer ${token}` : null;
}

/**
 * Gavus 401 – su kokia Authorization antrašte kartoti užklausą (null – nekartoti, 401 grąžinamas naudotojui).
 * Jei kol užklausa keliavo žetonas jau buvo atnaujintas (kitos užklausos), kartojame su dabartiniu be naujo atnaujinimo.
 */
async function authorizationForRetry(sent: string | null): Promise<string | null> {
  const current = bearer();
  if (current && current !== sent) return current;
  const result = await refreshSession();
  // Laikina bėda – ne „Sesija baigėsi“: naudotojas lieka prisijungęs ir mato kvietimą bandyti vėliau.
  if (result === 'unavailable') throw new ServerUnavailableError();
  return result === 'ok' ? bearer() : null;
}

/**
 * Užklausos siunčiamos per šią funkciją (openapi-fetch parinktis `fetch`), o ne per middleware: Expo pakeičia globalų
 * fetch savuoju, jo atsakymas nėra `Response` klasės, o middleware tai tikrina ir telefone meta klaidą.
 */
async function fetchWithBearer(request: Request): Promise<Response> {
  // Kopija pakartojimui: originalaus kūno (body) antrą kartą perskaityti nebegalima.
  const copy = request.clone();
  const sent = bearer();
  if (sent) request.headers.set('Authorization', sent);
  const response = await send(request);
  if (response.status !== 401) return response;
  const authorization = await authorizationForRetry(sent);
  if (!authorization) return response;
  copy.headers.set('Authorization', authorization);
  return send(copy);
}

/** fetch atmeta pažadą tik tada, kai užklausa nepasiekė serverio – tai paverčiame aiškia ryšio klaida. */
async function send(request: Request): Promise<Response> {
  // Demo režimas: atsako telefone esantis demo serveris (AsyncStorage), tinklas nenaudojamas.
  if (demoRole()) return handleDemoRequest(request);
  try {
    return await fetch(request);
  } catch {
    throw new NetworkError();
  }
}

export const api = createClient<paths>({ baseUrl: apiBaseUrl, fetch: fetchWithBearer });

/**
 * Tas pats paprastam fetch (čekio įkėlimas multipart/form-data): openapi-fetch failų formų
 * nesiunčia taip, kaip reikia Expo.
 */
export async function authorizedFetch(path: string, init: RequestInit): Promise<Response> {
  const attempt = async (authorization: string | null) => {
    const headers = new Headers(init.headers);
    if (authorization) headers.set('Authorization', authorization);
    try {
      return await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
    } catch {
      throw new NetworkError();
    }
  };
  const sent = bearer();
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
 * Išima duomenis iš openapi-fetch atsakymo; nepavykus meta `ApiError` – taip TanStack Query pamato klaidą
 * (pats openapi-fetch klaidų nemeta, o grąžina `error`).
 */
export async function unwrap<T>(request: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok || data === undefined) throw toApiError(response, error);
  return data;
}

/** Veiksmams, kurie grąžina 204 No Content (pvz., trynimas): turinio nėra, svarbu tik ar pavyko. */
export async function ensureOk(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await request;
  if (!response.ok) throw toApiError(response, error);
}
