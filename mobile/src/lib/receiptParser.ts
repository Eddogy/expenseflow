// Čekio teksto analizė (FR-14): iš ML Kit teksto išrenka sumą, datą, pardavėją ir dokumento Nr. kaip pasiūlymą.

/** Pardavėjas iš formos sąrašo (užtenka id, pavadinimo ir PVM kodo). */
export interface KnownVendor {
  id: number;
  name: string;
  vatCode: string;
}

export interface ReceiptGuess {
  /** Mokėtina suma (su PVM) arba null. */
  amount: number | null;
  /** Data yyyy-MM-dd arba null. */
  date: string | null;
  /** Atpažintas pardavėjas iš sąrašo (pagal PVM kodą arba pavadinimą). */
  vendorId: number | null;
  /** Pardavėjo pavadinimas taip, kaip jį „perskaitė“ telefonas (serveriui – istorijai). */
  vendorText: string | null;
  /** Dokumento (kvito) numeris, jei atitinka formos taisyklę. */
  receiptNumber: string | null;
}

/** Be diakritikų ir didžiosiomis: „Mokėti“ → „MOKETI“ – OCR lietuviškas raides kartais praranda. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// Pinigų suma čeke: 1–6 skaitmenys, kablelis arba taškas ir lygiai 2 skaitmenys („12,40“, „1 234.50“ – su tarpu tūkstančiams).
const MONEY = /(?<![0-9.,])([0-9]{1,3}(?:[  ][0-9]{3})*|[0-9]{1,6})[.,]([0-9]{2})(?![0-9])/g;

// Eilutės su mokėtina suma (dažniausi lietuviški ir angliški užrašai čekiuose).
const TOTAL_WORDS = ['MOKETI', 'APMOKETI', 'MOKETINA', 'IS VISO', 'ISVISO', 'VISO', 'SUMA', 'TOTAL', 'BENDRA SUMA'];
// Eilutės, kurių suma NĖRA mokėtina suma: PVM dalis, grynieji (žmogus gali duoti daugiau) ir grąža.
const NOT_TOTAL_WORDS = ['PVM', 'GRYNAIS', 'GRAZA', 'GRAZINTA', 'NUOLAIDA', 'VAT', 'CHANGE', 'CASH'];

function amountsIn(line: string): number[] {
  return [...line.matchAll(MONEY)].map((m) => Number(`${(m[1] ?? '').replace(/[  ]/g, '')}.${m[2] ?? '00'}`));
}

const hasWord = (line: string, words: readonly string[]) => words.some((w) => plain(line).includes(w));

/** Suma: pirmiausia eilutė su „Mokėti / Iš viso / Suma“ (arba kita eilutė po jos); jei tokios nėra – didžiausia suma čeke. */
function findAmount(lines: readonly string[]): number | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!hasWord(line, TOTAL_WORDS) || hasWord(line, NOT_TOTAL_WORDS)) continue;
    // Suma toje pačioje eilutėje, o jei ten jos nėra – kitoje (OCR užrašą ir skaičių kartais suskaido į dvi eilutes).
    const here = amountsIn(line);
    const found = here.length > 0 ? here : amountsIn(lines[i + 1] ?? '');
    if (found.length > 0) return Math.max(...found);
  }
  const all = lines.filter((l) => !hasWord(l, NOT_TOTAL_WORDS)).flatMap(amountsIn);
  return all.length > 0 ? Math.max(...all) : null;
}

/** Ar yyyy-MM-dd yra tikra diena (ne „2026-02-31“). */
function isCalendarDate(iso: string): boolean {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso;
}

const pad = (n: string | undefined) => (n ?? '').padStart(2, '0');

/** Data: „2026-12-04“, „2026.12.04“, „2026/12/04“ arba „04.12.2026“, „04-12-2026“, „04/12/2026“. Pirma tikra diena. */
function findDate(lines: readonly string[]): string | null {
  const text = lines.join('\n');
  const candidates: string[] = [];
  for (const m of text.matchAll(/(20[0-9]{2})[-./]([0-9]{1,2})[-./]([0-9]{1,2})(?![0-9])/g)) candidates.push(`${m[1]}-${pad(m[2])}-${pad(m[3])}`);
  for (const m of text.matchAll(/(?<![0-9])([0-9]{1,2})[-./]([0-9]{1,2})[-./](20[0-9]{2})/g)) candidates.push(`${m[3]}-${pad(m[2])}-${pad(m[1])}`);
  return candidates.find(isCalendarDate) ?? null;
}

/**
 * Pardavėjas: patikimiausia – PVM mokėtojo kodas („LT100001234567“), nes jis čeke būtinas ir vienareikšmis;
 * jei kodo nėra – pavadinimo pirmasis žodis (pvz., „CIRCLE“ iš „Circle K Kaunas Savanorių“) čeko viršuje.
 */
function findVendor(lines: readonly string[], vendors: readonly KnownVendor[]): number | null {
  const compact = plain(lines.join(' ')).replace(/\s+/g, '');
  const byCode = vendors.find((v) => v.vatCode.length >= 9 && compact.includes(plain(v.vatCode).replace(/\s+/g, '')));
  if (byCode) return byCode.id;

  // Pavadinimo paieška – tik čeko viršuje (pirmos 8 eilutės), nes apačioje būna prekių pavadinimai.
  const top = plain(lines.slice(0, 8).join(' '));
  let best: { id: number; score: number } | null = null;
  for (const v of vendors) {
    // Reikšmingi žodžiai: ≥ 3 raidės ir ne įmonės forma ar miestas (jie būna beveik visuose čekiuose).
    const words = plain(v.name)
      .split(/[^A-Z0-9]+/)
      .filter((w) => w.length >= 3 && !['UAB', 'AB', 'MB', 'VSI', 'KAUNAS', 'VILNIUS', 'KLAIPEDA'].includes(w));
    if (words.length === 0 || !top.includes(words[0] ?? '')) continue;
    const score = words.filter((w) => top.includes(w)).length;
    if (!best || score > best.score) best = { id: v.id, score };
  }
  return best?.id ?? null;
}

/** Pirmoji eilutė su raidėmis – dažniausiai pardavėjo pavadinimas (serveriui siunčiama kaip „atpažintas pardavėjas“). */
function firstTextLine(lines: readonly string[]): string | null {
  const line = lines.map((l) => l.trim()).find((l) => /[A-Za-zĄČĘĖĮŠŲŪŽąčęėįšųūž]{3,}/.test(l));
  return line ? line.slice(0, 100) : null;
}

/** Dokumento Nr.: tekstas po „Nr.“ (pvz., „Kvito Nr. 0412“, „Čekio Nr: CK-2026-0412“), jei atitinka formos taisyklę. */
function findReceiptNumber(lines: readonly string[]): string | null {
  for (const line of lines) {
    const m = plain(line).match(/\bNR\b\.?:?\s*([A-Z0-9/-]{3,30})/);
    const number = m?.[1];
    if (number && /[0-9]/.test(number)) return number;
  }
  return null;
}

/** ML Kit tekstas (blokai arba eilutės) → pasiūlymai formai. */
export function parseReceipt(texts: readonly string[], vendors: readonly KnownVendor[]): ReceiptGuess {
  // ML Kit grąžina blokus; kiekviename gali būti kelios eilutės – dirbame su eilutėmis.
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
