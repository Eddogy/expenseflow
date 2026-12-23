/** When there is no .env (development only): the Docker API through `adb reverse tcp:8080 tcp:8080`. */
const DEV_FALLBACK = 'http://localhost:8080';

/**
 * The base address has no "/" at the end (otherwise we would get "//api").
 * The release version must have an address, and only https://, so that tokens never travel unencrypted.
 */
export function resolveApiBaseUrl(raw: string | undefined, isDev: boolean): string {
  const url = (raw ?? '').trim().replace(/\/+$/, '');
  if (isDev) return url || DEV_FALLBACK;
  if (!url) throw new Error('EXPO_PUBLIC_API_URL is not set: the release version needs the address of the server (https://...).');
  if (!/^https:\/\//i.test(url)) throw new Error(`EXPO_PUBLIC_API_URL must start with https:// in the release version (now: ${url}).`);
  return url;
}
