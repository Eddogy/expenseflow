// How values are shown, and how input is checked (the same rules as on the server).

import { currentLanguage, t } from '@/i18n';

// Building a formatter is slow and a list needs many values, so each language has one, ready to use
const money = {
  en: new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }), // as written in the euro area: €1,234.50
  lt: new Intl.NumberFormat('lt-LT', { style: 'currency', currency: 'EUR' }), // 1 234,50 €
};

/** Amount with the euro sign, written the way the language writes it. */
export function formatMoney(value: number): string {
  return money[currentLanguage()].format(value);
}

/** 21 → "21 %" in Lithuanian, "21%" in English. */
export const formatPercent = (value: number): string => (currentLanguage() === 'lt' ? `${value}\u00a0%` : `${value}%`);

/** Only the number, as it is printed on a receipt: "12,40" or "12.40". */
export function formatAmount(value: number): string {
  return value.toLocaleString(currentLanguage() === 'lt' ? 'lt-LT' : 'en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** An account in groups of four, as banks write it. The spaces are ordinary, so with large letters it breaks between the groups. */
export const formatIban = (iban: string): string => iban.replace(/(.{4})(?=.)/g, '$1 ');

/** Number → form field: 12.4 → "12,40" in Lithuanian, "12.40" in English. Both are accepted when typed. */
export function amountToInput(value: number): string {
  return currentLanguage() === 'lt' ? value.toFixed(2).replace('.', ',') : value.toFixed(2);
}

// [0-9], so that the rule matches the website and the server.

/** An amount with a comma or a point and at most 2 digits after it. */
export const AMOUNT = /^[0-9]{1,7}([.,][0-9]{1,2})?$/;
/** Document number: 3–30 capital letters, digits, "-" or "/". */
export const RECEIPT_NUMBER = /^[A-Z0-9/-]{3,30}$/;
export const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function parseAmount(text: string): number | null {
  const trimmed = text.trim();
  return AMOUNT.test(trimmed) ? Number(trimmed.replace(',', '.')) : null;
}

/** "Today" in Lithuanian time, yyyy-MM-dd: the phone may be set to another time zone. */
export function todayLt(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vilnius',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Is yyyy-MM-dd a real day? JavaScript reads "2026-09-31" as 1 October, so the result is compared with the input. */
function isCalendarDate(date: string): boolean {
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === date;
}

/**
 * The date must not be in the future, older than 90 days or before the hire date. The 90 days do not apply to the date
 * that is already saved (`original`), or an old returned expense could never be corrected.
 */
export function validateExpenseDate(input: string, today: string = todayLt(), original: string | null = null, hireDate: string | null = null): true | string {
  const date = input.trim();
  if (!ISO_DATE.test(date)) return t('Enter the date as YYYY-MM-DD, e.g. 2026-10-11.');
  if (!isCalendarDate(date)) return t('There is no such date. Check the month and the day.');
  if (date > today) return t('The date cannot be in the future.');
  if (date !== original && date < addDays(today, -90)) return t('The date cannot be more than 90 days ago.');
  if (hireDate !== null && date < hireDate) return t('The date cannot be before the hire date ({{hireDate}}).', { hireDate });
  return true;
}

/**
 * First name for "Hello, Paulius". Lithuanian greets in the vocative: "Labas, Pauliau", "Labas, Gabriele".
 * An unusual ending stays as it is: the plain name is better than a wrong form.
 */
export function greetingName(name: string): string {
  if (currentLanguage() !== 'lt') return name;
  const rules: readonly (readonly [string, string])[] = [
    ['ius', 'iau'], // Paulius → Pauliau, Darius → Dariau
    ['as', 'ai'], // Petras → Petrai, Aleksas → Aleksai
    ['is', 'i'], // Kęstutis → Kęstuti
    ['ys', 'y'], // Jonys → Jony
    ['us', 'au'], // Linus → Linau
    ['ė', 'e'], // Gabrielė → Gabriele, Agnė → Agne
  ];
  for (const [ending, replacement] of rules) {
    if (name.endsWith(ending)) return name.slice(0, -ending.length) + replacement;
  }
  return name; // names in -a (Ona, Paulina) stay the same
}

/** ISO time (UTC) → "2026-11-29 13:05" in Lithuanian time (the database keeps UTC, people see local time). */
export function formatDateTimeLt(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vilnius',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`;
}
