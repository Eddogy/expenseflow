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
  /** The till has printed our company as the buyer: without that the VAT of a fuel receipt does not come back. */
  namesCompany: boolean;
}

/** Our own company, as it is printed when its card is shown at the till. */
export interface Buyer {
  name: string;
  vatCode: string;
}

/** Without diacritics and in capitals: "Mokėti" → "MOKETI", because OCR sometimes loses Lithuanian letters. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// An amount on a receipt: 1–6 digits, a comma or a point and exactly 2 digits ("12,40", or "1 234.50" with a space for thousands).
// Not the VAT rate ("A=21,00%"): on a small receipt it would be the largest number.
const MONEY = /(?<![0-9.,])([0-9]{1,3}(?:[  ][0-9]{3})*|[0-9]{1,6})[.,]([0-9]{2})(?![0-9]|\s?%)/g;

// Lines with the amount to pay (the most common Lithuanian and English wording on receipts), in groups from the surest one:
// "Suma" alone may also be a subtotal before the discounts, so "Mokėtina suma" is searched for first.
const TOTAL_WORDS = [['MOKETI'], ['IS VISO', 'ISVISO', 'VISO', 'SUMA', 'TOTAL']] as const;
// Lines whose amount is NOT the amount to pay: VAT, cash (people may give more), change, discounts and loyalty points.
const NOT_TOTAL_WORDS = ['PVM', 'GRYNAIS', 'GRAZA', 'GRAZINTA', 'NUOLAID', 'PINIG', 'TASK', 'VAT', 'CHANGE', 'CASH'];

function amountsIn(line: string): number[] {
  return [...line.matchAll(MONEY)].map((m) => Number(`${(m[1] ?? '').replace(/[  ]/g, '')}.${m[2] ?? '00'}`));
}

const hasWord = (line: string, words: readonly string[]) => words.some((w) => plain(line).includes(w));

// The VAT rates of Lithuania in percent, used only to check an amount
const VAT_RATES = [21, 12, 5];

const cents = (amount: number) => Math.round(amount * 100);

/** Does the receipt itself prove the amount: are "without VAT" and "VAT" printed too, and do they add up to it? */
function isProvedByVat(amount: number, printed: ReadonlySet<number>): boolean {
  const total = cents(amount);
  return VAT_RATES.some((rate) => {
    const vat = Math.round((total * rate) / (100 + rate));
    return [vat - 1, vat, vat + 1].some((v) => v > 0 && printed.has(v) && printed.has(total - v));
  });
}

/**
 * The amount when no label has a number next to it: a phone often reads the labels and the numbers as two columns.
 * The total is usually printed several times. If it also adds up with its VAT, it is sure; a larger repeated amount still
 * wins, because goods with different VAT rates (or a bottle deposit) add up separately.
 */
function findAmountWithoutLabel(lines: readonly string[]): number | null {
  const printed = lines.flatMap(amountsIn);
  const all = new Set(printed.map(cents));
  const proved = Math.max(0, ...printed.filter((amount) => isProvedByVat(amount, all)));

  const candidates = lines.filter((l) => !hasWord(l, NOT_TOTAL_WORDS)).flatMap(amountsIn);
  const times = (amount: number) => candidates.filter((c) => c === amount).length;
  const most = Math.max(0, ...candidates.map(times));
  const usual = Math.max(0, ...candidates.filter((amount) => times(amount) === most));
  const amount = proved > 0 && (most < 2 || usual < proved) ? proved : usual;
  return amount > 0 ? amount : null;
}

/** The amount: a line with "Mokėti / Iš viso / Suma" (or the line after it), otherwise worked out from all the numbers. */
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
  return findAmountWithoutLabel(lines);
}

/** Is yyyy-MM-dd a real day (not "2026-02-31")? */
function isCalendarDate(iso: string): boolean {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso;
}

const pad = (n: string | undefined) => (n ?? '').padStart(2, '0');

/**
 * The date: "2026-12-04", "2026.12.04", "2026/12/04" or "04.12.2026", "04-12-2026", "04/12/2026", also with a stray space
 * ("2026-11 -27"). A receipt prints it two or three times, so one misread digit loses; otherwise the first real day wins.
 */
function findDate(text: string): string | null {
  const found: string[] = [];
  for (const m of text.matchAll(/(20[0-9]{2}) ?[-./] ?([0-9]{1,2}) ?[-./] ?([0-9]{1,2})(?![0-9])/g)) found.push(`${m[1]}-${pad(m[2])}-${pad(m[3])}`);
  for (const m of text.matchAll(/(?<![0-9])([0-9]{1,2}) ?[-./] ?([0-9]{1,2}) ?[-./] ?(20[0-9]{2})/g)) found.push(`${m[3]}-${pad(m[2])}-${pad(m[1])}`);
  const days = found.filter(isCalendarDate);
  const times = (day: string) => days.filter((d) => d === day).length;
  const most = Math.max(0, ...days.map(times));
  return days.find((day) => times(day) === most) ?? null;
}

/**
 * "2926-12-22": one digit of the century was misread. Every receipt is of this century, so 20 is meant. Only for a sharp photo,
 * where the number was read too: in a blurred one the other digits are not to be trusted either.
 */
const withCentury = (text: string) => text.replace(/(?<![0-9])(?:2[0-9]|[0-9]0)(?=[0-9]{2} ?[-./] ?[0-9]{1,2} ?[-./] ?[0-9])/g, '20');

/** How many characters differ at the place where the code fits best. */
function distance(text: string, code: string): number {
  let best = code.length;
  for (let start = 0; start + code.length <= text.length; start++) {
    let wrong = 0;
    for (let i = 0; i < code.length && wrong < best; i++) if (text[start + i] !== code[i]) wrong++;
    best = Math.min(best, wrong);
  }
  return best;
}

/**
 * The vendor: the VAT code ("LT100001234567") is the most reliable, because a receipt must have it and it is unique;
 * without a code, the first word of the name (e.g. "OKTANA" of "Oktana, UAB") at the top of the receipt.
 */
function findVendor(lines: readonly string[], vendors: readonly KnownVendor[]): number | null {
  const compact = plain(lines.join(' ')).replace(/\s+/g, '');
  const byCode = vendors.find((v) => v.vatCode.length >= 9 && compact.includes(plain(v.vatCode).replace(/\s+/g, '')));
  if (byCode) return byCode.id;

  // One or two misread digits, if only one vendor is that close
  const close = vendors.filter((v) => v.vatCode.length >= 11 && distance(compact, plain(v.vatCode).replace(/\s+/g, '')) <= 2);
  if (close.length === 1) return close[0]?.id ?? null;

  // The name is searched only at the top (the first 8 lines), because product names come below.
  const top = plain(lines.slice(0, 8).join(' '));
  let best: { id: number; score: number } | null = null;
  for (const v of vendors) {
    // Meaningful words: ≥ 3 letters and not a company form or a city (almost every receipt has those).
    const words = plain(v.name)
      .split(/[^A-Z0-9]+/)
      .filter((w) => w.length >= 3 && ![...FORMS, 'KAUNAS', 'VILNIUS', 'KLAIPEDA'].includes(w));
    if (words.length === 0 || !top.includes(words[0] ?? '')) continue;
    const score = words.filter((w) => top.includes(w)).length;
    if (!best || score > best.score) best = { id: v.id, score };
  }
  return best?.id ?? null;
}

const FORMS = ['UAB', 'AB', 'MB', 'VSI'];

/** Our VAT code anywhere on the receipt (one or two digits may be misread), or our name on the line of the buyer. */
function isBuyer(lines: readonly string[], company: Buyer): boolean {
  const code = plain(company.vatCode).replace(/\s+/g, '');
  if (code.length >= 11 && distance(plain(lines.join(' ')).replace(/\s+/g, ''), code) <= 2) return true;
  const name = plain(company.name).split(/[^A-Z0-9]+/).find((word) => word.length >= 3 && !FORMS.includes(word));
  return name !== undefined && lines.some((line) => plain(line).includes('PIRKEJ') && plain(line).includes(name));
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

/**
 * Every till prints the date and the number of the receipt. If neither was read, the photo is blurred, and then its amount
 * cannot be trusted either: 50,68 easily turns into 58,68.
 */
export const isBlurred = (guess: ReceiptGuess) => guess.date === null && guess.receiptNumber === null;

/** ML Kit text (blocks or lines) → suggestions for the form. */
export function parseReceipt(texts: readonly string[], vendors: readonly KnownVendor[], company?: Buyer): ReceiptGuess {
  // ML Kit returns blocks, and a block may have several lines; we work with lines.
  const lines = texts.flatMap((t) => t.split(/\r?\n/)).map((l) => l.trim()).filter((l) => l.length > 0);
  const text = lines.join('\n');
  const vendorId = findVendor(lines, vendors);
  const receiptNumber = findReceiptNumber(lines);
  return {
    amount: findAmount(lines),
    date: findDate(text) ?? (receiptNumber === null ? null : findDate(withCentury(text))),
    vendorId,
    vendorText: vendors.find((v) => v.id === vendorId)?.name ?? firstTextLine(lines),
    receiptNumber,
    namesCompany: company !== undefined && isBuyer(lines, company),
  };
}
