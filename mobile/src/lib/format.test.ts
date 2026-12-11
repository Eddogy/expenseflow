import { addDays, formatMoney, formatDateTimeLt, parseAmount, todayLt, validateExpenseDate, vocative } from './format';

// Formos patikros: tos pačios taisyklės kaip svetainėje ir serveryje (suma, data).

describe('parseAmount', () => {
  it('priima kablelį ir tašką, ne daugiau 2 skaitmenų po jo', () => {
    expect(parseAmount('12,40')).toBe(12.4);
    expect(parseAmount(' 7.5 ')).toBe(7.5);
  });

  it('atmeta neteisingą įvestį', () => {
    expect(parseAmount('12,405')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });
});

describe('validateExpenseDate (R8: ne ateityje, ne senesnė nei 90 d.)', () => {
  const today = '2026-11-29';

  it('šiandien ir lygiai prieš 90 dienų – leidžiama', () => {
    expect(validateExpenseDate('2026-11-29', today)).toBe(true);
    expect(validateExpenseDate(addDays(today, -90), today)).toBe(true);
  });

  it('prieš 91 dieną ir ateitis – klaida', () => {
    expect(validateExpenseDate(addDays(today, -91), today)).toMatch('senesnė');
    expect(validateExpenseDate('2026-11-30', today)).toMatch('ateityje');
  });

  it('neegzistuojanti diena „2026-09-31“ ir blogas formatas – klaida', () => {
    expect(validateExpenseDate('2026-09-31', today)).toMatch('nėra');
    expect(validateExpenseDate('29.11.2026', today)).toMatch('formatu');
  });
});

describe('todayLt', () => {
  it('vėlyvas vakaras UTC – jau kita diena Lietuvoje', () => {
    expect(todayLt(new Date('2026-01-10T22:30:00Z'))).toBe('2026-01-11');
  });
});

describe('formatMoney', () => {
  it('euro su kableliu', () => {
    expect(formatMoney(11.2)).toMatch(/11,20\s€/);
  });
});

describe('vocative (šauksmininkas)', () => {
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
  ])('%s → %s', (name, expected) => {
    expect(vocative(name)).toBe(expected);
  });
});

describe('formatDateTimeLt', () => {
  it('UTC laikas rodomas Lietuvos laiku (žiema +2, vasara +3)', () => {
    expect(formatDateTimeLt('2026-01-10T22:30:00Z')).toBe('2026-01-11 00:30');
    expect(formatDateTimeLt('2026-07-10T10:05:00Z')).toBe('2026-07-10 13:05');
  });
});
