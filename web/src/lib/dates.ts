// Dates as "yyyy-MM-dd" text; calculated in UTC, so that a time zone or summer time cannot move the day.

import { t } from '../i18n/index.ts';
import { now } from './clock.ts';
import { perLocale } from './format.ts';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface DateParts {
  year: number;
  month: number; // 1–12
  day: number;
}

/** "2026-11-19" → its parts. Not a real date ("2026-02-30", "abc") → null. */
export function parseIso(value: string): DateParts | null {
  const match = ISO.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Date.UTC rolls a wrong day over (02-30 → 03-02), so we compare it back
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function toIso({ year, month, day }: DateParts): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function fromDate(date: Date): string {
  return toIso({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() });
}

/** How many days a month has (month: 1–12); day 0 is the last day of the previous month. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Day of the week: 0 = Monday … 6 = Sunday (in Lithuania a week starts on Monday). */
export function weekdayIndex({ year, month, day }: DateParts): number {
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7; // JS: 0 = Sunday, so it has to be shifted
}

/** Adds (or subtracts) days: addDays('2026-11-30', 1) → '2026-12-01'. An invalid date stays as it is. */
export function addDays(iso: string, days: number): string {
  const p = parseIso(iso);
  if (!p) return iso;
  return fromDate(new Date(Date.UTC(p.year, p.month - 1, p.day + days)));
}

/** Adds months; if that month has no such day (01-31 + 1 month), its last day is taken. */
export function addMonths(iso: string, months: number): string {
  const p = parseIso(iso);
  if (!p) return iso;
  const index = p.year * 12 + (p.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return toIso({ year, month, day: Math.min(p.day, daysInMonth(year, month)) });
}

/** Today's date by LITHUANIAN time (not the browser's): year-month-day put together from parts. */
export function todayLt(): string {
  // Parts and not a ready string: browsers differ in the "en-CA" format
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Vilnius', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** How many days back an expense can be submitted. */
export const EXPENSE_MAX_AGE_DAYS = 90;

/**
 * The date of an expense: not in the future, not older than 90 days and not before the hire date.
 * The 90-day limit does not apply to an unchanged date, or an old rejected expense could never be corrected.
 */
export function validateExpenseDate(value: string, today: string, original: string | null, hireDate: string | null = null): true | string {
  if (parseIso(value) === null) return t('Enter a date (yyyy-mm-dd).');
  // "yyyy-MM-dd" dates compare correctly as text: "2026-11-20" > "2026-09-30"
  if (value > today) return t('The date cannot be in the future.');
  if (value !== original && value < addDays(today, -EXPENSE_MAX_AGE_DAYS)) return t('The date cannot be more than {{expenseMaxAgeDays}} days ago.', { expenseMaxAgeDays: EXPENSE_MAX_AGE_DAYS });
  if (hireDate !== null && value < hireDate) return t('The date cannot be before the hire date ({{hireDate}}).', { hireDate });
  return true;
}

// Month and day names come from the browser itself
const monthTitleFormat = perLocale((locale) => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }));
const dayFormat = perLocale((locale) => new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }));
const weekdayFormat = perLocale((locale) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }));

/** "November 2026" */
export function monthTitle(iso: string): string {
  const p = parseIso(iso);
  return p ? monthTitleFormat().format(new Date(Date.UTC(p.year, p.month - 1, 1))) : '';
}

/** The full name of a day for a screen reader: "Thursday, 19 November 2026" */
export function dayLabel(iso: string): string {
  const p = parseIso(iso);
  return p ? dayFormat().format(new Date(Date.UTC(p.year, p.month - 1, p.day))) : '';
}

/** Short names of the days, starting with Monday. 2024-01-01 was a Monday. */
export function weekdayNames(): string[] {
  return Array.from({ length: 7 }, (_, i) => weekdayFormat().format(new Date(Date.UTC(2024, 0, 1 + i))));
}
