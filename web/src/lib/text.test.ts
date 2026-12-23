import { afterEach, describe, expect, it } from 'vitest';
import { chooseLanguage } from '../i18n/index.ts';
import { greetingName } from './text.ts';

describe('greetingName', () => {
  afterEach(() => chooseLanguage('en'));

  it('is the plain first name in English', () => {
    expect(greetingName('Paulius Jankauskas')).toBe('Paulius');
  });

  // "Labas, Pauliau": Lithuanian changes the ending of the name
  it.each([
    ['Paulius Jankauskas', 'Pauliau'],
    ['Tomas Kazlauskas', 'Tomai'],
    ['Eglė Petrauskienė', 'Egle'],
    ['Kęstutis Jonaitis', 'Kęstuti'],
    ['Kazys Binkis', 'Kazy'],
    ['Gabija Žukauskienė', 'Gabija'], // -a stays
    ['Ernestas Mikalauskas', 'Ernestai'],
    ['  Mantas  ', 'Mantai'],
    ['', ''],
  ])('%s → %s in Lithuanian', (input, expected) => {
    chooseLanguage('lt');
    expect(greetingName(input)).toBe(expected);
  });
});
