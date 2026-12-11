import { describe, expect, it } from 'vitest';
import { vocative } from './text.ts';

// Pasisveikinimo kreipinys: vardas šauksmininku („Labas, Pauliau“)
describe('vocative', () => {
  it.each([
    ['Paulius Jankauskas', 'Pauliau'],
    ['Tomas Kazlauskas', 'Tomai'],
    ['Eglė Petrauskienė', 'Egle'],
    ['Kęstutis Jonaitis', 'Kęstuti'],
    ['Kazys Binkis', 'Kazy'],
    ['Gabija Žukauskienė', 'Gabija'], // -a nesikeičia
    ['Ugnė Žukaitė', 'Ugne'],
    ['Ernestas Mikalauskas', 'Ernestai'],
    ['  Mantas  ', 'Mantai'], // tarpai kraštuose nesvarbūs
    ['', ''],
  ])('%s → %s', (input, expected) => {
    expect(vocative(input)).toBe(expected);
  });
});
