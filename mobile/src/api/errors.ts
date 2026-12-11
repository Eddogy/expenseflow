// API klaidos (ProblemDetails) paverčiamos ApiError su lietuvišku pranešimu.

const fallbackMessages: Record<number, string> = {
  400: 'Patikrinkite įvestus duomenis.',
  401: 'Sesija baigėsi – prisijunkite iš naujo.',
  403: 'Šis veiksmas jums neleidžiamas.',
  404: 'Įrašas nerastas.',
  409: 'Duomenys ką tik pasikeitė – atnaujinkite.',
  413: 'Failas per didelis (leidžiama iki 5 MB).',
  429: 'Per daug bandymų – palaukite minutę.',
};

/** Laukų klaidos: lauko vardas → pranešimai (serveris grąžina ValidationProblemDetails.errors). */
export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldErrors;

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Sesijos atnaujinti nepavyko dėl laikinos bėdos (nėra ryšio, 429, 5xx). Naudotojas lieka prisijungęs –
 * rodome ne „Sesija baigėsi“, o kvietimą pabandyti vėliau.
 */
export class ServerUnavailableError extends Error {
  constructor() {
    super('Serveris nepasiekiamas – bandykite vėliau.');
    this.name = 'ServerUnavailableError';
  }
}

/**
 * Užklausa nepasiekė serverio (nėra interneto, serveris išjungtas, baigėsi laukimo laikas). Mestį ją klientas pats
 * (client.ts), nes skirtingos aplinkos (Expo, Jest) nepavykusį fetch baigia skirtingų tipų klaidomis.
 */
export class NetworkError extends Error {
  constructor() {
    super('Nėra ryšio su serveriu. Patikrinkite internetą ir bandykite dar kartą.');
    this.name = 'NetworkError';
  }
}

/** Ar klaida – ryšio problema (tada naudotojui rodome „nėra ryšio“, o ne bendrą klaidą). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof NetworkError || error instanceof ServerUnavailableError || error instanceof TypeError;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Serverio atsakymas su klaida → ApiError. Pirmenybė serverio `detail`, kitaip – mūsų lietuviškas tekstas. */
export function toApiError(response: Response, body: unknown): ApiError {
  let message =
    fallbackMessages[response.status] ?? (response.status >= 500 ? 'Serverio klaida – bandykite vėliau.' : `Klaida (${response.status}).`);
  const fieldErrors: FieldErrors = {};
  if (isRecord(body)) {
    if (typeof body.detail === 'string') message = body.detail;
    if (isRecord(body.errors)) {
      for (const [key, value] of Object.entries(body.errors)) {
        // „$.amount“, „Expense.VendorId“ → „amount“, „vendorId“ (taip vadinasi formos laukai).
        const name = (key.replace(/^\$\./, '').split('.').pop() ?? '').replace(/^./, (c) => c.toLowerCase());
        if (Array.isArray(value)) fieldErrors[name] = value.filter((m): m is string => typeof m === 'string');
      }
    }
  }
  return new ApiError(response.status, message, fieldErrors);
}

/** Klaida → tekstas naudotojui. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof ServerUnavailableError || error instanceof NetworkError) return error.message;
  // TypeError – senasis fetch ryšio klaidos tipas; paliekame kaip atsarginį atvejį.
  if (error instanceof TypeError) return new NetworkError().message;
  return 'Įvyko nenumatyta klaida.';
}
