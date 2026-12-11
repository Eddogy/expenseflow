import { AMOUNT } from './patterns.ts';

// Sumos ir datos rodomos lietuviškai (lt-LT); duomenys saugomi ir siunčiami be formatavimo.

const money = new Intl.NumberFormat('lt-LT', { style: 'currency', currency: 'EUR' });
const number = new Intl.NumberFormat('lt-LT', { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('lt-LT', {
  timeZone: 'Europe/Vilnius', // DB ir API laikas – UTC, o naudotojui rodome Lietuvos laiką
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

/** 12.4 → „12,40 €“ */
export function formatMoney(value: number): string {
  return money.format(value);
}

/** Formos laukas → skaičius: „12,40“ arba „12.40“ → 12.4. Ne skaičius ar daugiau nei 2 skaitmenys po kablelio → null. */
export function parseAmount(text: string): number | null {
  const value = text.trim();
  if (!AMOUNT.test(value)) return null;
  return Number(value.replace(',', '.'));
}

/** Skaičius → formos laukas: 12.4 → „12,40“. */
export function amountToInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/** Skaičius lietuviškai (pvz., 1234.5 → „1 234,5“) */
export function formatNumber(value: number): string {
  return number.format(value);
}

// IBAN skaitosi lengviau grupėmis po 4 simbolius (LT83 8139 9869 …); duomenyse jis saugomas be tarpų.
export function formatIban(iban: string): string {
  return iban.replace(/(.{4})/g, '$1 ').trim();
}

/** API data jau yra „yyyy-MM-dd“ – tokią pat ir rodome. Nėra reikšmės → brūkšnelis. */
export function formatDate(value: string | null | undefined): string {
  return value ?? '–';
}

/** UTC laikas („…Z“) → Lietuvos laikas, pvz., „2026-10-11 14:05“. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '–';
  return dateTime.format(new Date(value));
}

/** UTC laikas → Lietuvos data be laiko, pvz., „2026-10-11“. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '–';
  return day.format(new Date(value));
}

/** Failo dydis žmogui: „1,2 MB“. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024)} KB`;
  return `${formatNumber(bytes / (1024 * 1024))} MB`;
}

// Šių metų skaičius pagal LIETUVOS laiką (ne naršyklės): naujųjų metų naktį kompiuteris kitoje juostoje rodytų kitus metus.
export function currentYearLt(): number {
  return Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: 'Europe/Vilnius' }).format(new Date()));
}

// Šio mėnesio numeris (1–12) pagal LIETUVOS laiką; naudojamas kaip numatytas mėnuo mėnesio ataskaitoje.
export function currentMonthLt(): number {
  return Number(new Intl.DateTimeFormat('en-CA', { month: 'numeric', timeZone: 'Europe/Vilnius' }).format(new Date()));
}

/**
 * Lietuviška daugiskaita pagal skaičių: 1 išlaida, 2–9 išlaidos, 10–20 ir 0 išlaidų, 21 išlaida, 22 išlaidos…
 * Taisyklė: baigiasi 1 (bet ne 11) – pirma forma; baigiasi 2–9 (bet ne 12–19) – antra; kitaip – trečia.
 * Pvz.: plural(3, ['išlaida', 'išlaidos', 'išlaidų']) → „3 išlaidos“.
 */
export function plural(count: number, forms: readonly [string, string, string]): string {
  const ones = count % 10;
  const tens = count % 100;
  const form = ones === 1 && tens !== 11 ? forms[0] : ones >= 2 && ones <= 9 && (tens < 12 || tens > 19) ? forms[1] : forms[2];
  return `${formatNumber(count)} ${form}`;
}
