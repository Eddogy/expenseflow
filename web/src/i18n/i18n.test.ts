// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import en from './en.json';
import { chooseLanguage, currentLanguage, t } from './index.ts';
import lt from './lt.json';

// Source files as text, so that a forgotten text is found here and not by a user
const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../api/schema.d.ts'], { query: '?raw', import: 'default', eager: true });

const parameters = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
const withoutForm = (key: string) => key.replace(/_(one|few|other)$/, '');
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

describe('translations', () => {
  afterEach(() => chooseLanguage('en'));

  it('keep the same parameters as the English text', () => {
    const wrong = Object.entries(lt).filter(([key, value]) => parameters(withoutForm(key)).join() !== parameters(value).join());
    expect(wrong).toEqual([]);
  });

  it('have every form a number needs', () => {
    const counted = new Set(Object.keys(lt).filter((key) => key !== withoutForm(key)).map(withoutForm));
    for (const key of counted) {
      for (const form of ['one', 'few', 'other']) expect(lt).toHaveProperty([`${key}_${form}`]);
      for (const form of ['one', 'other']) expect(en).toHaveProperty([`${key}_${form}`]);
    }
  });

  it('are all used', () => {
    const code = Object.values(sources).join('\n').replaceAll("\\'", "'");
    expect(Object.keys(lt).map(withoutForm).filter((key) => !code.includes(key))).toEqual([]);
  });

  it('are not bypassed: no Lithuanian text is left in the code', () => {
    // Allowed: the language's own name, month abbreviations, the endings of Lithuanian names, people of the demonstration, two places and the Czech crown
    const allowed = ['../components/LanguageSwitch.tsx', '../components/FlowBackground.tsx', '../lib/labels.ts', '../lib/text.ts', '../demo/people.ts'];
    const left = Object.entries(sources)
      .filter(([file]) => !allowed.includes(file))
      .flatMap(([file, code]) => withoutComments(code).split('\n').filter((line) => /[ąčęėįšųūžĄČĘĖĮŠŲŪŽ„“]/.test(line.replace(/Laisvės|Klaipėda|Eglė/g, ''))).map((line) => `${file}: ${line.trim()}`));
    expect(left).toEqual([]);
  });

  it('are not bypassed by Lithuanian words that have no special letters', () => {
    const words = (texts: string[]) => new Set(texts.flatMap((text) => text.toLowerCase().match(/\p{L}{6,}/gu) ?? []));
    const english = words(Object.keys(lt));
    const lithuanian = [...words(Object.values(lt))].filter((word) => !english.has(word));
    const texts = Object.entries(sources).filter(([file]) => !file.endsWith('LanguageSwitch.tsx')).map(([file, code]) => ({ file, words: words([withoutComments(code)]) }));
    expect(texts.flatMap(({ file, words: used }) => lithuanian.filter((word) => used.has(word)).map((word) => `${file}: ${word}`))).toEqual([]);
  });

  it('change with the number', () => {
    expect(t('{{count}} expenses', { count: 1 })).toBe('1 expense');
    expect(t('{{count}} expenses', { count: 11 })).toBe('11 expenses');
    chooseLanguage('lt');
    expect([1, 2, 10, 11, 21, 22, 112].map((count) => t('{{count}} expenses', { count }))).toEqual([
      '1 išlaida', '2 išlaidos', '10 išlaidų', '11 išlaidų', '21 išlaida', '22 išlaidos', '112 išlaidų',
    ]);
  });

  it('are remembered and marked on the page', () => {
    chooseLanguage('lt');
    expect(currentLanguage()).toBe('lt');
    expect(document.documentElement.lang).toBe('lt');
    expect(localStorage.getItem('expenseflow-language')).toBe('lt');
  });
});
