import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { t, type TextKey } from '../i18n/index.ts';

// The server's ProblemDetails → ApiError, shown above the form or next to a field.

export type FieldErrors = Record<string, string[]>;

// Messages for when the server has sent no explanation
const fallbackMessages: Record<number, TextKey> = {
  400: 'Check the entered data.',
  403: 'You are not allowed to do this.',
  404: 'Record not found.',
  409: 'The data conflicts with existing records.',
};

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldErrors;
  readonly traceId: string | undefined; // the request number of the server: the administrator finds the error in the log by it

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

/** The body of the answer (if it was JSON) → ApiError with a message for the user. */
export function toApiError(response: Response, body: unknown): ApiError {
  const status = response.status;
  const fallback = fallbackMessages[status];
  let message = fallback ? t(fallback) : status >= 500 ? t('Server error. Try again later.') : t('Error ({{status}}).', { status });
  const fieldErrors: FieldErrors = {};
  let traceId: string | undefined;

  if (isRecord(body)) {
    if (typeof body.traceId === 'string') traceId = body.traceId;
    // "detail" says what happened in the person's language; "title" is only the general name of the error
    if (typeof body.detail === 'string') message = body.detail;

    if (isRecord(body.errors)) {
      for (const [key, value] of Object.entries(body.errors)) {
        if (Array.isArray(value)) fieldErrors[key] = value.filter((m): m is string => typeof m === 'string');
      }
    }
  }
  return new ApiError(status, message, fieldErrors, traceId);
}

/** An error described for the user: what happened, what to do and the request number. */
export interface ErrorDescription {
  title: string;
  text: string;
  code: string; // e.g. "502" or "connection"
  traceId?: string;
  canRetry: boolean;
  signIn: boolean;
}

export function describeError(error: unknown): ErrorDescription {
  // The browser got no answer at all (no internet, server is off, blocked)
  if (!(error instanceof ApiError)) {
    return {
      title: t('No connection to the server'),
      text: t('Check your internet connection. If it works, the server may be restarting, which takes up to a minute.'),
      code: t('network'),
      canRetry: true,
      signIn: false,
    };
  }
  const code = String(error.status);
  const base = { code, traceId: error.traceId, signIn: false };
  // A 500 without a request number came not from our server but from a proxy (our server is off or restarting)
  if (error.status === 502 || error.status === 503 || error.status === 504 || (error.status === 500 && !error.traceId)) {
    return { ...base, title: t('The server is not responding'), text: t('It is probably restarting. Your data is safe, and this page will try to connect again by itself.'), canRetry: true };
  }
  if (error.status >= 500) {
    return { ...base, title: t('Something went wrong on the server'), text: t('Nothing was changed. If it happens again, give the number below to your administrator.'), canRetry: true };
  }
  if (error.status === 401) {
    return { ...base, title: t('Your session has ended'), text: t('For security you are signed out after a while without activity. Sign in to continue.'), canRetry: false, signIn: true };
  }
  if (error.status === 403) {
    return { ...base, title: t('You do not have access'), text: t('{{message}} If you need access, ask your administrator.', { message: error.message }), canRetry: false };
  }
  if (error.status === 404) {
    return { ...base, title: t('Not found'), text: t('This record was deleted, or it belongs to someone else and you cannot see it.'), canRetry: false };
  }
  if (error.status === 409) {
    return { ...base, title: t('The data has just changed'), text: t('{{message}} Refresh the page to see the latest data.', { message: error.message }), canRetry: true };
  }
  if (error.status === 429) {
    return { ...base, title: t('Too many attempts'), text: t('Wait a minute and try again.'), canRetry: true };
  }
  return { ...base, title: t('That did not work'), text: error.message, canRetry: true };
}

/** The field key of the server → the name of the form field: "$.amount", "Vendor.VatCode" → "amount", "vatCode". */
export function normalizeFieldKey(key: string): string {
  const last = key.replace(/^\$\./, '').split('.').pop() ?? '';
  return last.length > 0 ? last.charAt(0).toLowerCase() + last.slice(1) : '';
}

/**
 * Shows the server's field errors next to the form fields (React Hook Form setError).
 * Returns the messages that belong to no field: the page shows them above the form.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
  fieldNames: readonly Path<T>[],
): string[] {
  const unmatched: string[] = [];
  let focused = false; // focus only the first field with an error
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

/** Any error → text for the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  // TypeError: the browser did not reach the server (it is off, or there is no connection)
  if (error instanceof TypeError) return t('Could not reach the server.');
  return t('An unexpected error occurred.');
}
