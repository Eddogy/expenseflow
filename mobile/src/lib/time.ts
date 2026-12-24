/** A typed time of the day → "HH:mm". People write "7", "730", "7.30" and "07:30"; not a time → null. */
export function parseTime(text: string): string | null {
  const match = /^(\d{1,2})(?:[:. ]?(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** The server sends seconds too: "07:30:00" → "07:30". */
export const shortTime = (time: string) => time.slice(0, 5);
