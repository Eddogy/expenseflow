// Turns API errors (ProblemDetails) into an ApiError with a message for the user.

import { t, type TextKey } from '@/i18n';


const fallbackMessages: Record<number, TextKey> = {
  400: 'Check the entered data.',
  401: 'Your session has ended. Sign in again.',
  403: 'You are not allowed to do this.',
  404: 'Record not found.',
  409: 'The data has just changed. Refresh it.',
  413: 'The file is too large. The limit is 5 MB.',
  429: 'Too many attempts. Wait a minute.',
};

/** Field errors: field name → messages (the server sends them as ValidationProblemDetails.errors). */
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
 * The session could not be refreshed because of a temporary problem (no connection, 429, 5xx). The user stays signed in
 * and sees an invitation to try later, not "session ended".
 */
export class ServerUnavailableError extends Error {
  constructor() {
    super(t('The server cannot be reached. Try again later.'));
    this.name = 'ServerUnavailableError';
  }
}

/**
 * The request did not reach the server (no internet, server is off, timeout). The client throws this itself
 * (client.ts), because Expo and Jest end a failed fetch with errors of different types.
 */
export class NetworkError extends Error {
  constructor() {
    super(t('No connection to the server. Check the internet and try again.'));
    this.name = 'NetworkError';
  }
}

/** Is it a connection problem? Then the user sees "no connection" and not a general error. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof NetworkError || error instanceof ServerUnavailableError || error instanceof TypeError;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** An error answer of the server → ApiError. The server's `detail` comes first, then our own text. */
export function toApiError(response: Response, body: unknown): ApiError {
  const fallback = fallbackMessages[response.status];
  let message = fallback
    ? t(fallback)
    : response.status >= 500
      ? t('Server error. Try again later.')
      : t('Error ({{status}}).', { status: response.status });
  const fieldErrors: FieldErrors = {};
  if (isRecord(body)) {
    if (typeof body.detail === 'string') message = body.detail;
    if (isRecord(body.errors)) {
      for (const [key, value] of Object.entries(body.errors)) {
        // "$.amount", "Expense.VendorId" → "amount", "vendorId" (the names of the form fields).
        const name = (key.replace(/^\$\./, '').split('.').pop() ?? '').replace(/^./, (c) => c.toLowerCase());
        if (Array.isArray(value)) fieldErrors[name] = value.filter((m): m is string => typeof m === 'string');
      }
    }
  }
  return new ApiError(response.status, message, fieldErrors);
}

/** An error → the text for the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof ServerUnavailableError || error instanceof NetworkError) return error.message;
  // TypeError is how the old fetch reports a connection error; kept as a fallback.
  if (error instanceof TypeError) return new NetworkError().message;
  return t('An unexpected error occurred.');
}
