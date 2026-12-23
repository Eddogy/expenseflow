import { currentLanguage } from '../i18n/index.ts';

/** For searching: without diacritics and in small letters, so that "zukauskas" finds "Žukauskas". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * First name for "Hello, Paulius". Lithuanian greets in the vocative: "Labas, Pauliau", "Labas, Egle".
 * Only the usual endings are changed; an unusual name stays as it is.
 */
export function greetingName(fullName: string): string {
  const name = fullName.trim().split(/\s+/)[0] ?? '';
  if (currentLanguage() !== 'lt') return name;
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
