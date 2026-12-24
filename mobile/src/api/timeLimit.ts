// With a weak signal a request can hang for minutes; the person should rather hear that there is no connection
export const REQUEST_MS = 20_000;
export const UPLOAD_MS = 60_000;

/** A signal that ends the request after a while, or when the screen no longer needs the answer. */
export function timeLimit(ms: number, outer?: AbortSignal | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  if (outer?.aborted) controller.abort();
  outer?.addEventListener('abort', () => controller.abort());
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}
