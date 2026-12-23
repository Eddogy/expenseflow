import { describe, expect, it } from 'vitest';
import { chooseLanguage } from '../i18n/index.ts';
import { todayLt, validateExpenseDate } from './dates.ts';
import { amountToInput, parseAmount } from './format.ts';

// "Today" is a parameter, so the test does not depend on the day it runs
const today = '2026-11-20';

describe('validateExpenseDate (R8)', () => {
  it('today is accepted', () => expect(validateExpenseDate(today, today, null)).toBe(true));
  it('rytoj – klaida', () => expect(validateExpenseDate('2026-11-21', today, null)).toBe('The date cannot be in the future.'));
  it('90 days ago is still accepted, 91 is not', () => {
    expect(validateExpenseDate('2026-08-22', today, null)).toBe(true);
    expect(validateExpenseDate('2026-08-21', today, null)).not.toBe(true);
  });
  it('an old date is accepted when editing did not change it', () => expect(validateExpenseDate('2026-06-07', today, '2026-06-07')).toBe(true));
  it('a date before the hire date is refused', () => expect(validateExpenseDate('2026-11-01', today, null, '2026-11-10')).not.toBe(true));
  it('a date that does not exist is refused', () => expect(validateExpenseDate('2026-02-30', today, null)).not.toBe(true));
});

describe('parseAmount and amountToInput', () => {
  it('accept a comma and a dot', () => {
    expect(parseAmount('12,40')).toBe(12.4);
    expect(parseAmount('12.4')).toBe(12.4);
  });
  it('three decimals or letters give null', () => {
    expect(parseAmount('1,005')).toBeNull();
    expect(parseAmount('12 €')).toBeNull();
  });
  it('12.4 → 12.40 in English, 12,40 in Lithuanian', () => {
    expect(amountToInput(12.4)).toBe('12.40');
    chooseLanguage('lt');
    expect(amountToInput(12.4)).toBe('12,40');
    chooseLanguage('en');
  });
});

describe('todayLt', () => {
  it('returns the date as yyyy-mm-dd', () => expect(todayLt()).toMatch(/^\d{4}-\d{2}-\d{2}$/));
});
