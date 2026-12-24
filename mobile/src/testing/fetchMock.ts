// A fake server for tests: `route('POST /api/v1/auth/refresh', ...)` says what to answer.

export interface RecordedCall {
  /** "POST /api/v1/auth/refresh" */
  key: string;
  authorization: string | null;
  /** The JSON body (if there was one), otherwise undefined. */
  body: unknown;
}

type Handler = (request: Request, body: unknown) => Response | Promise<Response>;

const routes = new Map<string, Handler>();
const recorded: RecordedCall[] = [];

export const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const request = input instanceof Request ? input.clone() : new Request(input, init);
  const key = `${request.method} ${new URL(request.url).pathname}`;
  const text = await request.clone().text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined; // e.g. multipart/form-data
  }
  recorded.push({ key, authorization: request.headers.get('Authorization'), body });

  const handler = routes.get(key);
  if (!handler) throw new Error(`The test does not say what to answer to ${key}.`);
  return Promise.race([handler(request, body), aborted(init?.signal)]);
});

/** Like the real fetch, gives up when the request is cancelled. */
function aborted(signal: AbortSignal | null | undefined): Promise<never> {
  return new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(new Error('Aborted'))));
}

// Tests must import this module first: openapi-fetch takes the global fetch at the moment the client is created.
globalThis.fetch = fetchMock as typeof fetch;

export function route(key: string, handler: Handler): void {
  routes.set(key, handler);
}

export function callsTo(key: string): RecordedCall[] {
  return recorded.filter((call) => call.key === key);
}

/** Clears the routes and the records. First waits for the background requests of the previous test (e.g. revoking a token). */
export async function resetFetchMock(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  routes.clear();
  recorded.length = 0;
  fetchMock.mockClear();
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
