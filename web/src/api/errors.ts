import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

// Serverio ProblemDetails → ApiError, rodomas virš formos arba prie lauko.

export type FieldErrors = Record<string, string[]>;

// Pranešimai, kai serveris pats paaiškinimo neatsiuntė
const fallbackMessages: Record<number, string> = {
  400: 'Patikrinkite įvestus duomenis.',
  403: 'Šis veiksmas jums neleidžiamas.',
  404: 'Įrašas nerastas.',
  409: 'Duomenys prieštarauja esamiems įrašams.',
};

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldErrors;
  readonly traceId: string | undefined; // serverio užklausos numeris – pagal jį administratorius randa klaidą žurnale

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}, traceId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.traceId = traceId;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Atsakymo kūnas (jei buvo JSON) → ApiError su lietuvišku pranešimu. */
export function toApiError(response: Response, body: unknown): ApiError {
  const status = response.status;
  let message = fallbackMessages[status] ?? (status >= 500 ? 'Serverio klaida – bandykite vėliau.' : `Klaida (${status}).`);
  const fieldErrors: FieldErrors = {};
  let traceId: string | undefined;

  if (isRecord(body)) {
    if (typeof body.traceId === 'string') traceId = body.traceId;
    // detail – konkreti priežastis lietuviškai; standartinis anglų k. pavadinimas naudotojui nerodomas
    const detail = typeof body.detail === 'string' ? body.detail : undefined;
    const title = typeof body.title === 'string' ? body.title : undefined;
    if (detail) message = detail;
    else if (title && !title.startsWith('One or more')) message = title;

    if (isRecord(body.errors)) {
      for (const [key, value] of Object.entries(body.errors)) {
        if (Array.isArray(value)) fieldErrors[key] = value.filter((m): m is string => typeof m === 'string');
      }
    }
  }
  return new ApiError(status, message, fieldErrors, traceId);
}

/** Klaidos aprašas naudotojui: kas nutiko, ką daryti ir serverio užklausos numeris. */
export interface ErrorDescription {
  title: string;
  text: string;
  code: string; // pvz., „502“ arba „ryšys“
  traceId?: string;
  canRetry: boolean;
  signIn: boolean;
}

export function describeError(error: unknown): ErrorDescription {
  // Naršyklė iš viso negavo atsakymo (nėra interneto, serveris išjungtas, užblokuota)
  if (!(error instanceof ApiError)) {
    return {
      title: 'Nėra ryšio su serveriu',
      text: 'Naršyklė negavo atsakymo iš ExpenseFlow serverio. Patikrinkite interneto ryšį; jei jis veikia, serveris gali būti perkraunamas – paprastai tai trunka iki minutės.',
      code: 'ryšys',
      canRetry: true,
      signIn: false,
    };
  }
  const code = String(error.status);
  const base = { code, traceId: error.traceId, signIn: false };
  // 500 be serverio užklausos numerio – atsakė ne mūsų serveris, o tarpinis (serveris išjungtas ar perkraunamas)
  if (error.status === 502 || error.status === 503 || error.status === 504 || (error.status === 500 && !error.traceId)) {
    return { ...base, title: 'Serveris neatsako', text: 'ExpenseFlow serveris šiuo metu nepasiekiamas – greičiausiai jis perkraunamas. Jūsų duomenys niekur nedingo; puslapis bandys prisijungti pats.', canRetry: true };
  }
  if (error.status >= 500) {
    return { ...base, title: 'Serveryje įvyko klaida', text: 'Užklausa nepavyko dėl netikėtos serverio klaidos, todėl niekas nebuvo pakeista. Jei klaida kartojasi, praneškite administratoriui ir nurodykite žemiau esantį klaidos numerį.', canRetry: true };
  }
  if (error.status === 401) {
    return { ...base, title: 'Sesija baigėsi', text: 'Dėl saugumo sesija baigiasi po ilgesnio neveiklumo. Prisijunkite iš naujo – būsite grąžinti į sistemą.', canRetry: false, signIn: true };
  }
  if (error.status === 403) {
    return { ...base, title: 'Neturite teisės', text: `${error.message} Jei manote, kad prieiga jums reikalinga, kreipkitės į administratorių.`, canRetry: false };
  }
  if (error.status === 404) {
    return { ...base, title: 'Nerasta', text: 'Įrašas nerastas: jis galėjo būti ištrintas, arba jis priklauso kitam darbuotojui ir jums nematomas.', canRetry: false };
  }
  if (error.status === 409) {
    return { ...base, title: 'Duomenys ką tik pasikeitė', text: `${error.message} Atnaujinkite puslapį, kad matytumėte naujausius duomenis.`, canRetry: true };
  }
  if (error.status === 429) {
    return { ...base, title: 'Per daug bandymų', text: 'Per trumpą laiką atlikta per daug užklausų. Palaukite minutę ir bandykite dar kartą.', canRetry: true };
  }
  return { ...base, title: 'Nepavyko', text: error.message, canRetry: true };
}

/** Serverio lauko raktas → formos lauko vardas: „$.amount“, „Vendor.VatCode“ → „amount“, „vatCode“. */
export function normalizeFieldKey(key: string): string {
  const last = key.replace(/^\$\./, '').split('.').pop() ?? '';
  return last.length > 0 ? last.charAt(0).toLowerCase() + last.slice(1) : '';
}

/**
 * Laukų klaidas iš serverio parodo prie atitinkamų formos laukų (React Hook Form setError).
 * Grąžina pranešimus, kurių nepavyko priskirti jokiam laukui: juos puslapis rodo virš formos.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
  fieldNames: readonly Path<T>[],
): string[] {
  const unmatched: string[] = [];
  let focused = false; // fokusas – tik pirmam laukui su klaida
  for (const [key, messages] of Object.entries(error.fieldErrors)) {
    const name = normalizeFieldKey(key);
    const field = fieldNames.find((f) => f === name);
    const text = messages.join(' ');
    if (field) {
      setError(field, { type: 'server', message: text }, { shouldFocus: !focused });
      focused = true;
    } else if (text) unmatched.push(text);
  }
  return unmatched;
}

/** Bet kokia klaida → tekstas naudotojui. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  // TypeError – naršyklė nepasiekė serverio (išjungtas, nėra ryšio)
  if (error instanceof TypeError) return 'Nepavyko susisiekti su serveriu.';
  return 'Įvyko nenumatyta klaida.';
}
