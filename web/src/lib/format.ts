import { currentLanguage, currentLocale } from '../i18n/index.ts';
import { now } from './clock.ts';
import { AMOUNT } from './patterns.ts';

// Amounts and dates for people. Data is stored and sent without formatting.

/** Building a formatter is slow and tables need hundreds of values, so there is one for each language. */
export function perLocale<T>(create: (locale: string) => T): () => T {
  const ready = new Map<string, T>();
  return () => {
    const locale = currentLocale();
    let formatter = ready.get(locale);
    if (formatter === undefined) {
      formatter = create(locale);
      ready.set(locale, formatter);
    }
    return formatter;
  };
}

const money = perLocale((locale) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }));
const roundMoney = perLocale((locale) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }));
const number = perLocale((locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }));

const amount = perLocale((locale) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

const percent = perLocale((locale) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }));

// Always the Lithuanian order, 2026-11-19 14:05: it reads the same way in every language
const dateTime = new Intl.DateTimeFormat('lt-LT', {
  timeZone: 'Europe/Vilnius', // The database and the API keep UTC, and the user sees Lithuanian time
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const day = new Intl.DateTimeFormat('lt-LT', {
  timeZone: 'Europe/Vilnius',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 12.4 → "12,40 €" in Lithuanian, "€12.40" in English. */
export function formatMoney(value: number): string {
  return money().format(value);
}

/** 12.4 → "12,40" or "12.40": an amount without the euro sign, as it is printed on a receipt. */
export function formatAmount(value: number): string {
  return amount().format(value);
}

/** 21 → "21 %" in Lithuanian, "21%" in English. */
export function formatPercent(value: number): string {
  return percent().format(value / 100);
}

/** Whole euros, for charts. */
export function formatRoundMoney(value: number): string {
  return roundMoney().format(value);
}

/** Form field → number: "12,40" or "12.40" → 12.4. Not a number, or more than 2 decimals → null. */
export function parseAmount(text: string): number | null {
  const value = text.trim();
  if (!AMOUNT.test(value)) return null;
  return Number(value.replace(',', '.'));
}

/** Number → form field: 12.4 → "12,40" in Lithuanian, "12.40" in English. */
export function amountToInput(value: number): string {
  return currentLanguage() === 'lt' ? value.toFixed(2).replace('.', ',') : value.toFixed(2);
}

/** A number in the user's language (1234.5 → "1 234,5" or "1,234.5") */
export function formatNumber(value: number): string {
  return number().format(value);
}

// An IBAN is easier to read in groups of 4 (LT83 8139 9869 …); in the data it has no spaces.
export function formatIban(iban: string): string {
  return iban.replace(/(.{4})/g, '$1 ').trim();
}

/** An API date is already "yyyy-MM-dd", so it is shown as it is. No value → a dash. */
export function formatDate(value: string | null | undefined): string {
  return value ?? '–';
}

/** UTC time ("…Z") → Lithuanian time, e.g. "2026-10-11 14:05". */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '–';
  return dateTime.format(new Date(value));
}

/** UTC time → a Lithuanian date without the time, e.g. "2026-10-11". */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '–';
  return day.format(new Date(value));
}

/** A file size for people: "1.2 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024)} KB`;
  return `${formatNumber(bytes / (1024 * 1024))} MB`;
}

// The year by Lithuanian time, not the browser's
export function currentYearLt(): number {
  return Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: 'Europe/Vilnius' }).format(now()));
}

// The number of this month (1–12) by LITHUANIAN time; the default month of the monthly report.
export function currentMonthLt(): number {
  return Number(new Intl.DateTimeFormat('en-CA', { month: 'numeric', timeZone: 'Europe/Vilnius' }).format(now()));
}
