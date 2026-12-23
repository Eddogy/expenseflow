// Reading a receipt: picks the amount, date, vendor and document number out of the ML Kit text as suggestions.

/** A vendor from the list of the form (id, name and VAT code are enough). */
export interface KnownVendor {
  id: number;
  name: string;
  vatCode: string;
}

export interface ReceiptGuess {
  /** The amount to pay (with VAT) or null. */
  amount: number | null;
  /** The date as yyyy-MM-dd or null. */
  date: string | null;
  /** The vendor found in the list (by VAT code or name). */
  vendorId: number | null;
  /** The vendor name as the phone "read" it (for the history on the server). */
  vendorText: string | null;
  /** The number of the document, if it matches the rule of the form. */
  receiptNumber: string | null;
}

/** Without diacritics and in capitals: "Mokėti" → "MOKETI", because OCR sometimes loses Lithuanian letters. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// An amount on a receipt: 1–6 digits, a comma or a point and exactly 2 digits ("12,40", or "1 234.50" with a space for thousands).
const MONEY = /(?<![0-9.,])([0-9]{1,3}(?:[  ][0-9]{3})*|[0-9]{1,6})[.,]([0-9]{2})(?![0-9])/g;

// Lines with the amount to pay (the most common Lithuanian and English wording on receipts), in groups from the surest one:
// "Suma" alone may also be a subtotal before the discounts, so "Mokėtina suma" is searched for first.
const TOTAL_WORDS = [['MOKETI'], ['IS VISO', 'ISVISO', 'VISO', 'SUMA', 'TOTAL']] as const;
// Lines whose amount is NOT the amount to pay: VAT, cash (people may give more), change, discounts and loyalty points.
const NOT_TOTAL_WORDS = ['PVM', 'GRYNAIS', 'GRAZA', 'GRAZINTA', 'NUOLAID', 'PINIG', 'TASK', 'VAT', 'CHANGE', 'CASH'];

function amountsIn(line: string): number[] {
  return [...line.matchAll(MONEY)].map((m) => Number(`${(m[1] ?? '').replace(/[  ]/g, '')}.${m[2] ?? '00'}`));
}

const hasWord = (line: string, words: readonly string[]) => words.some((w) => plain(line).includes(w));

/** The amount: first a line with "Mokėti / Iš viso / Suma" (or the line after it); without one, the largest amount on the receipt. */
function findAmount(lines: readonly string[]): number | null {
  for (const words of TOTAL_WORDS) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      if (!hasWord(line, words) || hasWord(line, NOT_TOTAL_WORDS)) continue;
      // The amount on the same line, or on the next one (OCR sometimes splits the label and the number into two lines).
      const here = amountsIn(line);
      const found = here.length > 0 ? here : amountsIn(lines[i + 1] ?? '');
      if (found.length > 0) return Math.max(...found);
    }
  }
  const all = lines.filter((l) => !hasWord(l, NOT_TOTAL_WORDS)).flatMap(amountsIn);
  return all.length > 0 ? Math.max(...all) : null;
}

/** Is yyyy-MM-dd a real day (not "2026-02-31")? */
function isCalendarDate(iso: string): boolean {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso;
}

const pad = (n: string | undefined) => (n ?? '').padStart(2, '0');

/** The date: "2026-12-04", "2026.12.04", "2026/12/04" or "04.12.2026", "04-12-2026", "04/12/2026". The first real day wins. */
function findDate(lines: readonly string[]): string | null {
  const text = lines.join('\n');
  const candidates: string[] = [];
  for (const m of text.matchAll(/(20[0-9]{2})[-./]([0-9]{1,2})[-./]([0-9]{1,2})(?![0-9])/g)) candidates.push(`${m[1]}-${pad(m[2])}-${pad(m[3])}`);
  for (const m of text.matchAll(/(?<![0-9])([0-9]{1,2})[-./]([0-9]{1,2})[-./](20[0-9]{2})/g)) candidates.push(`${m[3]}-${pad(m[2])}-${pad(m[1])}`);
  return candidates.find(isCalendarDate) ?? null;
}

/**
 * The vendor: the VAT code ("LT100001234567") is the most reliable, because a receipt must have it and it is unique;
 * without a code, the first word of the name (e.g. "OKTANA" of "Oktana, UAB") at the top of the receipt.
 */
function findVendor(lines: readonly string[], vendors: readonly KnownVendor[]): number | null {
  const compact = plain(lines.join(' ')).replace(/\s+/g, '');
  const byCode = vendors.find((v) => v.vatCode.length >= 9 && compact.includes(plain(v.vatCode).replace(/\s+/g, '')));
  if (byCode) return byCode.id;

  // The name is searched only at the top (the first 8 lines), because product names come below.
  const top = plain(lines.slice(0, 8).join(' '));
  let best: { id: number; score: number } | null = null;
  for (const v of vendors) {
    // Meaningful words: ≥ 3 letters and not a company form or a city (almost every receipt has those).
    const words = plain(v.name)
      .split(/[^A-Z0-9]+/)
      .filter((w) => w.length >= 3 && !['UAB', 'AB', 'MB', 'VSI', 'KAUNAS', 'VILNIUS', 'KLAIPEDA'].includes(w));
    if (words.length === 0 || !top.includes(words[0] ?? '')) continue;
    const score = words.filter((w) => top.includes(w)).length;
    if (!best || score > best.score) best = { id: v.id, score };
  }
  return best?.id ?? null;
}

/** The first line with letters is usually the vendor's name (sent to the server as the recognised vendor). */
function firstTextLine(lines: readonly string[]): string | null {
  const line = lines.map((l) => l.trim()).find((l) => /[A-Za-zĄČĘĖĮŠŲŪŽąčęėįšųūž]{3,}/.test(l));
  return line ? line.slice(0, 100) : null;
}

// Where the number of the document is written, from the surest place. "Dokumento numeris" is in the check block that every
// new Lithuanian till prints at the bottom; a plain "Nr." comes last, because it may belong to something else.
const NUMBER_PLACES = [
  /\bDOKUMENTO NUMERIS\b:?\s*([A-Z0-9/-]{3,30})/,
  /\b(?:KVITO|CEKIO|SASKAITOS|FAKTUROS)\b.*?\bNR\b\.?:?\s*([A-Z0-9/-]{3,30})/,
  /(?<!KASA |KASOS )\bNR\b\.?:?\s*([A-Z0-9/-]{3,30})/,
];

/** Without the slip of the card terminal: it has its own "Dokumento Nr." and "Kvito Nr.", and they belong to the bank. */
function withoutCardSlip(lines: readonly string[]): string[] {
  let inSlip = false;
  return lines.filter((line) => {
    const text = plain(line);
    if (/MOKEJIMAS KORTELE|TERMINAL ID/.test(text)) inSlip = true;
    // The check block at the bottom is not part of the slip, even if the end of the slip was not recognised
    if (/PATIKRINIMUI|DOKUMENTO NUMERIS/.test(text)) inSlip = false;
    // The first line after the slip: the retrieval number (RRN) of the bank ends it
    const last = inSlip && /\bRRN\b/.test(text);
    const keep = !inSlip;
    if (last) inSlip = false;
    return keep;
  });
}

/** Document number: e.g. "Dokumento numeris: 93497", "Kvito Nr. 0412", "Čekio Nr: 190/098", if it matches the rule of the form. */
function findReceiptNumber(lines: readonly string[]): string | null {
  const text = withoutCardSlip(lines).map(plain);
  for (const place of NUMBER_PLACES) {
    for (const line of text) {
      const number = line.match(place)?.[1];
      if (number && /[0-9]/.test(number)) return number;
    }
  }
  return null;
}

/** ML Kit text (blocks or lines) → suggestions for the form. */
export function parseReceipt(texts: readonly string[], vendors: readonly KnownVendor[]): ReceiptGuess {
  // ML Kit returns blocks, and a block may have several lines; we work with lines.
  const lines = texts.flatMap((t) => t.split(/\r?\n/)).map((l) => l.trim()).filter((l) => l.length > 0);
  const vendorId = findVendor(lines, vendors);
  return {
    amount: findAmount(lines),
    date: findDate(lines),
    vendorId,
    vendorText: vendors.find((v) => v.id === vendorId)?.name ?? firstTextLine(lines),
    receiptNumber: findReceiptNumber(lines),
  };
}
