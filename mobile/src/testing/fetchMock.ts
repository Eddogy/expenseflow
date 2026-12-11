// Netikras serveris testams: `route('POST /api/v1/auth/refresh', ...)` nurodo, ką atsakyti.

export interface RecordedCall {
  /** „POST /api/v1/auth/refresh“ */
  key: string;
  authorization: string | null;
  /** JSON kūnas (jei buvo), kitaip undefined. */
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
    body = undefined; // pvz., multipart/form-data
  }
  recorded.push({ key, authorization: request.headers.get('Authorization'), body });

  const handler = routes.get(key);
  if (!handler) throw new Error(`Bandyme nenurodytas atsakymas į ${key}.`);
  return handler(request, body);
});
// Testuose šį modulį importuoti pirmą: openapi-fetch pasiima globalų fetch, kai kuriamas klientas.
globalThis.fetch = fetchMock as typeof fetch;

export function route(key: string, handler: Handler): void {
  routes.set(key, handler);
}

export function callsTo(key: string): RecordedCall[] {
  return recorded.filter((call) => call.key === key);
}

/** Išvalo maršrutus ir įrašus. Pirma palaukia, kol baigsis ankstesnio bandymo fono užklausos (pvz., žetono atšaukimas). */
export async function resetFetchMock(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  routes.clear();
  recorded.length = 0;
  fetchMock.mockClear();
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
