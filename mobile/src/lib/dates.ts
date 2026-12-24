// Months as "2026-11" and days as "2026-11-19" text, calculated in UTC, so that a time zone cannot move the day.

/** moveMonth('2026-12', 1) → '2027-01' */
export function moveMonth(month: string, by: number): string {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The weeks of a month from Monday to Sunday; null is an empty place before the first or after the last day. */
export function monthWeeks(month: string): (string | null)[][] {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1;
  const before = (new Date(Date.UTC(year, index, 1)).getUTCDay() + 6) % 7; // JavaScript counts from Sunday
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const weeks: (string | null)[][] = [];
  for (let first = 1 - before; first <= count; first += 7) {
    weeks.push(Array.from({ length: 7 }, (_, i) => (first + i >= 1 && first + i <= count ? `${month}-${String(first + i).padStart(2, '0')}` : null)));
  }
  return weeks;
}
