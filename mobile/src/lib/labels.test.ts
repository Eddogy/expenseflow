import { categoryLabels, monthTitle } from './labels';

describe('monthTitle', () => {
  it('data → „2026 m. lapkritis“', () => {
    expect(monthTitle('2026-11-23')).toBe('2026 m. lapkritis');
    expect(monthTitle('2026-01-02')).toBe('2026 m. sausis');
  });
});

describe('kategorijos', () => {
  it('kiekviena turi lietuvišką pavadinimą', () => {
    expect(Object.values(categoryLabels).every((label) => label.length > 0)).toBe(true);
  });
});
