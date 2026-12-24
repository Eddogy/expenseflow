import { changeLanguage } from 'i18next';

import { categoryLabel, categoryValues, documentLabel, monthTitle, statusLabel } from './labels';

describe('monthTitle', () => {
  it('follows the language', async () => {
    expect(monthTitle('2026-11-23')).toBe('November 2026');
    await changeLanguage('lt');
    expect(monthTitle('2026-11-23')).toBe('2026 m. lapkritis');
    expect(monthTitle('2026-01-02')).toBe('2026 m. sausis');
  });
});

describe('names shown instead of the API codes', () => {
  it('are words, not codes', () => {
    expect(categoryValues.map(categoryLabel)).toContain('Client entertainment');
    expect(documentLabel('CashReceipt')).toBe('Till receipt');
  });

  it('are looked up again after the language changes', async () => {
    expect(statusLabel('Paid')).toBe('Paid');
    await changeLanguage('lt');
    expect(statusLabel('Paid')).toBe('Apmokėta');
    expect(categoryLabel('Fuel')).toBe('Degalai');
  });
});
