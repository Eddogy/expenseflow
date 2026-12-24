import { changeLanguage } from 'i18next';

import { addDays, amountToInput, formatMoney, formatDateTimeLt, parseAmount, todayLt, validateExpenseDate, greetingName } from './format';

// Form checks: the same rules as on the website and the server (amount, date).

describe('parseAmount', () => {
  it('accepts a comma and a point, with up to 2 digits after it', () => {
    expect(parseAmount('12,40')).toBe(12.4);
    expect(parseAmount(' 7.5 ')).toBe(7.5);
  });

  it('refuses anything else', () => {
    expect(parseAmount('12,405')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });
});

describe('validateExpenseDate (not in the future, not more than 90 days ago)', () => {
  const today = '2026-11-29';

  it('today and exactly 90 days ago are allowed', () => {
    expect(validateExpenseDate('2026-11-29', today)).toBe(true);
    expect(validateExpenseDate(addDays(today, -90), today)).toBe(true);
  });

  it('91 days ago and the future are not', () => {
    expect(validateExpenseDate(addDays(today, -91), today)).toMatch('90 days');
    expect(validateExpenseDate('2026-11-30', today)).toMatch('future');
  });

  it('the saved date of an old expense stays allowed, a day before the first day of work never is', () => {
    expect(validateExpenseDate('2026-03-01', today, '2026-03-01')).toBe(true);
    expect(validateExpenseDate('2026-11-01', today, null, '2026-11-15')).toMatch('hire date');
  });

  it('a day that does not exist (2026-09-31) and a wrong format are not', () => {
    expect(validateExpenseDate('2026-09-31', today)).toMatch('no such date');
    expect(validateExpenseDate('29.11.2026', today)).toMatch('YYYY-MM-DD');
  });
});

describe('todayLt', () => {
  it('late evening in UTC is already the next day in Lithuania', () => {
    expect(todayLt(new Date('2026-01-10T22:30:00Z'))).toBe('2026-01-11');
  });
});

describe('formatMoney', () => {
  it('the euro sign, the point and the comma follow the language', async () => {
    expect(formatMoney(1234.5)).toBe('€1,234.50');
    expect(amountToInput(12.4)).toBe('12.40');
    await changeLanguage('lt');
    expect(formatMoney(1234.5)).toMatch(/1\s234,50\s€/);
    expect(amountToInput(12.4)).toBe('12,40');
  });
});

describe('greetingName (Lithuanian greetingName)', () => {
  it.each([
    ['Paulius', 'Pauliau'],
    ['Darius', 'Dariau'],
    ['Petras', 'Petrai'],
    ['Aleksas', 'Aleksai'],
    ['Feliksas', 'Feliksai'],
    ['Tomas', 'Tomai'],
    ['Gabrielė', 'Gabriele'],
    ['Agnė', 'Agne'],
    ['Kęstutis', 'Kęstuti'],
    ['Ona', 'Ona'],
    ['Paulina', 'Paulina'],
  ])('%s → %s', async (name, expected) => {
    await changeLanguage('lt');
    expect(greetingName(name)).toBe(expected);
  });
});

describe('formatDateTimeLt', () => {
  it('UTC is shown as Lithuanian time (+2 in winter, +3 in summer)', () => {
    expect(formatDateTimeLt('2026-01-10T22:30:00Z')).toBe('2026-01-11 00:30');
    expect(formatDateTimeLt('2026-07-10T10:05:00Z')).toBe('2026-07-10 13:05');
  });
});
