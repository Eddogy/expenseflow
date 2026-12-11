/** Kai .env nėra (tik kūrimo versijoje): Docker API per `adb reverse tcp:8080 tcp:8080`. */
const DEV_FALLBACK = 'http://localhost:8080';

/**
 * Bazinis adresas be „/“ gale (kitaip gautųsi „//api“).
 * Release versijoje adresas privalomas ir tik https://, kad žetonai nekeliautų nešifruoti.
 */
export function resolveApiBaseUrl(raw: string | undefined, isDev: boolean): string {
  const url = (raw ?? '').trim().replace(/\/+$/, '');
  if (isDev) return url || DEV_FALLBACK;
  if (!url) throw new Error('EXPO_PUBLIC_API_URL nenurodytas – laidos versijai būtinas serverio adresas (https://...).');
  if (!/^https:\/\//i.test(url)) throw new Error(`EXPO_PUBLIC_API_URL turi prasidėti https:// laidos versijoje (dabar: ${url}).`);
  return url;
}
