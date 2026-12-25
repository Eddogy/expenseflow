/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { changeLanguage } from 'i18next';

import en from './en.json';
import { t } from './index';
import lt from './lt.json';
import { pluralForm } from './pluralRules';

// A new sentence without a translation, or a translation nobody uses any more, must not get into the app unnoticed.

const translations: Record<string, string> = lt;
const src = join(__dirname, '..');
const code = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|\.d\.ts$|^i18n|^testing/.test(file))
  .map((file) => ({ file, text: readFileSync(join(src, file), 'utf8') }));
const values = (text: string) => (text.match(/\{\{\w+\}\}/g) ?? []).sort();

describe('translations', () => {
  it('keep the same values', () => {
    expect(Object.entries(translations).filter(([key, text]) => values(key).join() !== values(text).join())).toEqual([]);
  });

  it('are all used', () => {
    const all = code.map((c) => c.text).join('\n');
    const unused = Object.keys(translations).filter((key) => !all.includes(key.replace(/_(one|few|other)$/, '')) && !all.includes(key.replace(/"/g, '\\"')));
    expect(unused).toEqual([]);
  });

  it('leave no Lithuanian text in the code', () => {
    // Words of paper receipts, names of months, days and people are Lithuanian on purpose
    const allowed = /receiptParser|labels\.ts|format\.ts|demo.people\.ts/;
    const strings = /(['"`])(?:(?!\1)[^\\\n]|\\.)*\1|>[^<>{}\n]+</g;
    const left = code
      .filter((c) => !allowed.test(c.file))
      .flatMap((c) => c.text.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '').match(strings) ?? [])
      .filter((s) => /[ąčęėįšųūž]/i.test(s.replace('Klaipėda', ''))); // a city keeps its name in English too
    expect(left).toEqual([]);
  });

  it('leave no Lithuanian words without special letters in the code', () => {
    const words = (texts: string[]) => new Set(texts.flatMap((text) => text.toLowerCase().match(/\p{L}{6,}/gu) ?? []));
    const english = words(Object.keys(translations));
    const lithuanian = [...words(Object.values(translations))].filter((word) => !english.has(word));
    const left = code
      .filter((c) => !/receiptParser/.test(c.file))
      .flatMap((c) => {
        const used = words([c.text.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '')]);
        return lithuanian.filter((word) => used.has(word)).map((word) => `${c.file}: ${word}`);
      });
    expect(left).toEqual([]);
  });
});

describe('numbers of things', () => {
  it.each([
    [1, '1 išlaida'],
    [2, '2 išlaidos'],
    [10, '10 išlaidų'],
    [11, '11 išlaidų'],
    [21, '21 išlaida'],
    [112, '112 išlaidų'],
  ])('%i → "%s"', async (count, expected) => {
    await changeLanguage('lt');
    expect(t('{{count}} expenses', { count })).toBe(expected);
  });

  it('English has two forms', () => {
    expect(t('{{count}} expenses', { count: 1 })).toBe('1 expense');
    expect(t('{{count}} expenses', { count: 0 })).toBe('0 expenses');
    // Every sentence with a number has both. The English file has nothing else, only the jobs that in Lithuanian differ for a woman
    expect(Object.keys(en).filter((key) => !/_(one|other|she)$/.test(key))).toEqual([]);
    expect(Object.keys(translations).filter((key) => key.endsWith('_one') && !(key in en))).toEqual([]);
  });

  // The phone's engine may lack Intl.PluralRules, and then our own rules are used: they must agree with the standard ones
  it.each(['lt', 'en'])('our own rules agree with the standard ones (%s)', (language) => {
    const standard = new Intl.PluralRules(language);
    for (let n = 0; n <= 250; n++) expect(pluralForm(language, n)).toBe(standard.select(n));
  });
});
