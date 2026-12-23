import { afterEach, describe, expect, it } from 'vitest';
import { chooseLanguage } from '../i18n/index.ts';
import { formatMoney, formatRoundMoney } from './format.ts';

// Intl puts no-break spaces between the number and the sign; ordinary spaces make the expectations readable
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('amounts follow the language', () => {
  afterEach(() => chooseLanguage('en'));

  it('English', () => {
    expect(formatMoney(1234.5)).toBe('€1,234.50');
    expect(formatRoundMoney(1234.5)).toBe('€1,235');
  });

  it('Lithuanian', () => {
    chooseLanguage('lt');
    expect(plain(formatMoney(1234.5))).toBe('1 234,50 €');
    expect(plain(formatRoundMoney(1234.5))).toBe('1 235 €');
  });
});
