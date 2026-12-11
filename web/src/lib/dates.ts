// Datos „yyyy-MM-dd“ tekstu; skaičiuojama UTC, kad laiko juosta ar vasaros laikas nepastumtų dienos.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface DateParts {
  year: number;
  month: number; // 1–12
  day: number;
}

/** „2026-11-19“ → dalys. Netikra data („2026-02-30“, „abc“) → null. */
export function parseIso(value: string): DateParts | null {
  const match = ISO.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Date.UTC netikrą dieną „perverčia“ į kitą mėnesį (02-30 → 03-02), todėl lyginame atgal: jei skiriasi, data netikra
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

/** Kiek dienų mėnesyje (month: 1–12); diena 0 – paskutinė ankstesnio mėnesio diena. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Savaitės diena: 0 = pirmadienis … 6 = sekmadienis (Lietuvoje savaitė prasideda pirmadieniu). */
export function weekdayIndex({ year, month, day }: DateParts): number {
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7; // JS: 0 = sekmadienis, todėl postūmis
}

/** Prideda (ar atima) dienų: addDays('2026-11-30', 1) → '2026-12-01'. Netinkamą datą palieka kaip yra. */
export function addDays(iso: string, days: number): string {
  const p = parseIso(iso);
  if (!p) return iso;
  return fromDate(new Date(Date.UTC(p.year, p.month - 1, p.day + days)));
}

/** Prideda mėnesių; jei tame mėnesyje tokios dienos nėra (01-31 + 1 mėn.), imama paskutinė mėnesio diena. */
export function addMonths(iso: string, months: number): string {
  const p = parseIso(iso);
  if (!p) return iso;
  const index = p.year * 12 + (p.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return toIso({ year, month, day: Math.min(p.day, daysInMonth(year, month)) });
}

/** Šiandienos data pagal LIETUVOS laiką (ne naršyklės): metai-mėnuo-diena sudedami iš dalių. */
export function todayLt(): string {
  // Dalys, ne gatava eilutė: „en-CA“ formatas skiriasi tarp naršyklių (Safari grąžindavo „12/1/2026“)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Vilnius', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Kiek dienų atgal galima pateikti išlaidą (R8). */
export const EXPENSE_MAX_AGE_DAYS = 90;

/**
 * R8: išlaidos data – ne ateityje, ne senesnė nei 90 dienų ir ne ankstesnė už įdarbinimo datą.
 * Nepakeistai datai 90 dienų riba netikrinama, kitaip seną atmestą išlaidą būtų neįmanoma pataisyti (R1).
 */
export function validateExpenseDate(value: string, today: string, original: string | null, hireDate?: string): true | string {
  if (parseIso(value) === null) return 'Įveskite datą (yyyy-mm-dd).';
  // Datos „yyyy-MM-dd“ tekstu lyginamos teisingai: „2026-11-20“ > „2026-09-30“
  if (value > today) return 'Data negali būti ateityje.';
  if (value !== original && value < addDays(today, -EXPENSE_MAX_AGE_DAYS)) return `Data negali būti senesnė nei ${EXPENSE_MAX_AGE_DAYS} dienų.`;
  if (hireDate !== undefined && value < hireDate) return `Data negali būti ankstesnė už įdarbinimo datą (${hireDate}).`;
  return true;
}

// Lietuviški mėnesių ir dienų pavadinimai – iš Intl.
const monthTitleFormat = new Intl.DateTimeFormat('lt-LT', { year: 'numeric', month: 'long', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('lt-LT', { dateStyle: 'full', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('lt-LT', { weekday: 'short', timeZone: 'UTC' });

/** „2026 m. lapkritis“ */
export function monthTitle(iso: string): string {
  const p = parseIso(iso);
  return p ? monthTitleFormat.format(new Date(Date.UTC(p.year, p.month - 1, 1))) : '';
}

/** Pilnas dienos pavadinimas ekrano skaitytuvui: „2026 m. lapkričio 19 d., ketvirtadienis“ */
export function dayLabel(iso: string): string {
  const p = parseIso(iso);
  return p ? dayFormat.format(new Date(Date.UTC(p.year, p.month - 1, p.day))) : '';
}

/** Savaitės dienų santrumpos pradedant pirmadieniu: Pr, An, Tr, Kt, Pn, Št, Sk. 2024-01-01 buvo pirmadienis. */
export function weekdayNames(): string[] {
  return Array.from({ length: 7 }, (_, i) => weekdayFormat.format(new Date(Date.UTC(2024, 0, 1 + i))));
}
