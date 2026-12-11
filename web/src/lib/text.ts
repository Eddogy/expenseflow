/** Paieškai: be diakritikų ir mažosiomis, kad „zukauskas“ rastų „Žukauskas“. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Vardas šauksmininku pasisveikinimui: „Labas, Pauliau“, „Labas, Egle“.
 * Keičiama tik įprasta galūnė; išimtims lieka vardininkas.
 */
export function vocative(fullName: string): string {
  const name = fullName.trim().split(/\s+/)[0] ?? '';
  const rules: readonly [string, string][] = [
    ['ius', 'iau'],
    ['ys', 'y'],
    ['as', 'ai'],
    ['is', 'i'],
    ['us', 'au'],
    ['ė', 'e'],
  ];
  for (const [ending, replacement] of rules) {
    if (name.length > ending.length + 1 && name.endsWith(ending)) return name.slice(0, -ending.length) + replacement;
  }
  return name;
}
