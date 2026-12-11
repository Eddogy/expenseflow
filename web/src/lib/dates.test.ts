import { describe, expect, it } from 'vitest';
import { todayLt, validateExpenseDate } from './dates.ts';
import { amountToInput, parseAmount } from './format.ts';

// R8: „šiandien“ paduodama kaip parametras – todėl testas nepriklauso nuo to, kurią dieną jis paleistas
const today = '2026-11-20';

describe('validateExpenseDate (R8)', () => {
  it('šiandien – tinka', () => expect(validateExpenseDate(today, today, null)).toBe(true));
  it('rytoj – klaida', () => expect(validateExpenseDate('2026-11-21', today, null)).toBe('Data negali būti ateityje.'));
  it('prieš 90 dienų – dar tinka, prieš 91 – nebe', () => {
    expect(validateExpenseDate('2026-08-22', today, null)).toBe(true);
    expect(validateExpenseDate('2026-08-21', today, null)).not.toBe(true);
  });
  it('taisant nepakeista sena data – tinka (R1)', () => expect(validateExpenseDate('2026-06-07', today, '2026-06-07')).toBe(true));
  it('prieš įdarbinimą – klaida', () => expect(validateExpenseDate('2026-11-01', today, null, '2026-11-10')).not.toBe(true));
  it('netikra data – klaida', () => expect(validateExpenseDate('2026-02-30', today, null)).not.toBe(true));
});

describe('parseAmount ir amountToInput', () => {
  it('kablelis ir taškas', () => {
    expect(parseAmount('12,40')).toBe(12.4);
    expect(parseAmount('12.4')).toBe(12.4);
  });
  it('trys skaitmenys po kablelio ar raidės – null', () => {
    expect(parseAmount('1,005')).toBeNull();
    expect(parseAmount('12 €')).toBeNull();
  });
  it('12.4 → „12,40“', () => expect(amountToInput(12.4)).toBe('12,40'));
});

describe('todayLt', () => {
  it('grąžina datą formatu yyyy-mm-dd', () => expect(todayLt()).toMatch(/^\d{4}-\d{2}-\d{2}$/));
});
