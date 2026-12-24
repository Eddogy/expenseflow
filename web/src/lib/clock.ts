// What time it is. Everything that needs "today" asks here, because the demonstration lives on the day it was made
// (its sample receipts are pictures with dates printed on them).

const DAY = 86_400_000;
let daysBack = 0;

export const now = (): Date => new Date(Date.now() - daysBack * DAY);

/** From now on "today" is this day; the hours go on as usual. */
export function liveOn(day: string): void {
  daysBack = Math.floor(Date.now() / DAY) - Date.parse(day) / DAY;
}
