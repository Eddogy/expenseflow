// Rodymas lietuviškai ir įvesties tikrinimas (taisyklės tos pačios kaip serveryje).

const money = new Intl.NumberFormat('lt-LT', { style: 'currency', currency: 'EUR' });

/** Suma su kableliu ir euro ženklu, pvz., „1 234,50 €“. */
export function formatMoney(value: number): string {
  return money.format(value);
}

// [0-9], kad taisyklė sutaptų su svetaine ir serveriu.

/** Suma su kableliu arba tašku, ne daugiau kaip 2 skaitmenys po jo. */
export const AMOUNT = /^[0-9]{1,7}([.,][0-9]{1,2})?$/;
/** Dokumento numeris: 3–30 didžiųjų raidžių, skaitmenų, „-“ arba „/“. */
export const RECEIPT_NUMBER = /^[A-Z0-9/-]{3,30}$/;
export const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function parseAmount(text: string): number | null {
  const trimmed = text.trim();
  return AMOUNT.test(trimmed) ? Number(trimmed.replace(',', '.')) : null;
}

/** „Šiandien“ Lietuvos laiku (R8), yyyy-MM-dd: telefono laiko juosta gali būti kita. */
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

/** Ar yyyy-MM-dd yra tikra diena („2026-09-31“ JavaScript perskaito kaip spalio 1 d., todėl rezultatą lyginame su įvestimi). */
function isCalendarDate(date: string): boolean {
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === date;
}

/** R8: data – ne ateityje ir ne senesnė nei 90 dienų. Tarpai kraštuose nuimami (klaviatūra juos kartais prideda). */
export function validateExpenseDate(input: string, today: string = todayLt()): true | string {
  const date = input.trim();
  if (!ISO_DATE.test(date)) return 'Data – formatu MMMM-MM-DD, pvz., 2026-10-11.';
  if (!isCalendarDate(date)) return 'Tokios datos nėra – patikrinkite mėnesį ir dieną.';
  if (date > today) return 'Data negali būti ateityje.';
  if (date < addDays(today, -90)) return 'Data negali būti senesnė nei 90 dienų.';
  return true;
}

/**
 * Vardas šauksmininko linksniu: „Paulius“ → „Pauliau“, „Gabrielė“ → „Gabriele“.
 * Nežinomos galūnės lieka nepakeistos – geriau vardininkas nei klaidingas linksnis.
 */
export function vocative(name: string): string {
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
  return name; // -a (Ona, Paulina) vardininkas ir šauksmininkas sutampa
}

/** ISO laikas (UTC) → „2026-11-29 13:05“ Lietuvos laiku (DB laikas UTC, naudotojui rodome vietinį). */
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
