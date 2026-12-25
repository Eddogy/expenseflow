import type { MonthlyReport, TeamSummary } from '@/api/types';

import { byCategory, firstDay, monthsAway, teamOf } from './reports';

const row = (employeeId: number, month: number, totalAmount: number) => ({ employeeId, employeeName: `Person ${employeeId}`, month, totalAmount }) as TeamSummary['rows'][number];

describe('reports', () => {
  it('step over the end of a year', () => {
    expect(monthsAway({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthsAway({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(firstDay({ year: 2026, month: 3 })).toBe('2026-03-01');
  });

  it('show the team of one month, the largest amount first', () => {
    const summary = { rows: [row(1, 11, 5), row(2, 11, 20), row(1, 12, 99)] } as TeamSummary;
    expect(teamOf(summary, 11).map((p) => p.id)).toEqual([2, 1]);
  });

  it('add up a month by category', () => {
    const rows = [
      { category: 'Fuel', amount: 0.1 },
      { category: 'Meals', amount: 7 },
      { category: 'Fuel', amount: 0.2 },
    ] as MonthlyReport['rows'];
    expect(byCategory(rows)).toEqual([
      { category: 'Meals', amount: 7 },
      { category: 'Fuel', amount: 0.3 },
    ]);
  });
});
