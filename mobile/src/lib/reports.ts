import type { ExpenseCategory, MonthlyReport, TeamSummary } from '@/api/types';

import { todayLt } from './format';

export interface Month {
  year: number;
  /** 1–12 */
  month: number;
}

export function thisMonth(): Month {
  const [year, month] = todayLt().split('-').map(Number);
  return { year: year ?? 0, month: month ?? 1 };
}

export function monthsAway({ year, month }: Month, by: number): Month {
  const count = year * 12 + month - 1 + by;
  return { year: Math.floor(count / 12), month: (count % 12) + 1 };
}

/** The first day of a month, written as a date. */
export const firstDay = ({ year, month }: Month): string => `${year}-${String(month).padStart(2, '0')}-01`;

export interface TeamMember {
  id: number;
  name: string;
  total: number;
  paid: number;
  approved: number;
  /** How many wait for the manager, and how many were sent back. */
  waiting: number;
  returned: number;
}

/** The server sends a row for each person and month. Whoever spent most is first. */
export function teamOf(summary: TeamSummary, month: number): TeamMember[] {
  return summary.rows
    .filter((row) => row.month === month)
    .map((row) => ({
      id: row.employeeId,
      name: row.employeeName,
      total: row.totalAmount,
      paid: row.paidAmount,
      approved: row.approvedAmount,
      waiting: row.submittedCount,
      returned: row.rejectedCount,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Amounts by category, the largest first. Added up in cents, so that 0.1 + 0.2 stays 0.3. */
export function byCategory(rows: MonthlyReport['rows']): { category: ExpenseCategory; amount: number }[] {
  const cents = new Map<ExpenseCategory, number>();
  for (const row of rows) cents.set(row.category, (cents.get(row.category) ?? 0) + Math.round(row.amount * 100));
  return [...cents].map(([category, sum]) => ({ category, amount: sum / 100 })).sort((a, b) => b.amount - a.amount);
}
