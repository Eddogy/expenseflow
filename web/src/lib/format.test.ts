import { describe, expect, it } from 'vitest';
import { plural } from './format.ts';

// Lietuviška daugiskaita: 1 išlaida, 2–9 išlaidos, 0 ir 10–20 išlaidų, 21 išlaida…
describe('plural', () => {
  const forms = ['išlaida', 'išlaidos', 'išlaidų'] as const;
  it.each([
    [1, '1 išlaida'],
    [2, '2 išlaidos'],
    [9, '9 išlaidos'],
    [0, '0 išlaidų'],
    [10, '10 išlaidų'],
    [11, '11 išlaidų'],
    [15, '15 išlaidų'],
    [21, '21 išlaida'],
    [22, '22 išlaidos'],
    [112, '112 išlaidų'],
  ])('%i → %s', (n, expected) => {
    expect(plural(n, forms)).toBe(expected);
  });
});
