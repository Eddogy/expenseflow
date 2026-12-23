import type { ExpenseCategory, MonthlyReport } from '../../api/types.ts';

/** Amounts by category, the largest first. Added up in cents, so 0.1 + 0.2 stays 0.3. */
export function byCategory(rows: MonthlyReport['rows']): { category: ExpenseCategory; amount: number }[] {
  const cents = new Map<ExpenseCategory, number>();
  for (const row of rows) cents.set(row.category, (cents.get(row.category) ?? 0) + Math.round(row.amount * 100));
  return [...cents].map(([category, sum]) => ({ category, amount: sum / 100 })).sort((a, b) => b.amount - a.amount);
}
