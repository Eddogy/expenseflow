import type { DepartmentSummary, ExpenseStatus } from '../../api/types.ts';

/** How many expenses each status has. */
export type StatusCounts = Record<ExpenseStatus, number>;

/** What one person (or the whole team) spent in a month or a year. */
export interface TeamTotals {
  counts: StatusCounts;
  /** Everything except the rejected ones. */
  total: number;
  /** Approved but not paid yet, and already paid. */
  approvedAmount: number;
  paidAmount: number;
}

export interface TeamRow extends TeamTotals {
  employeeId: number;
  employeeName: string;
}

export interface TeamReport {
  rows: TeamRow[];
  all: TeamTotals;
}

const nothing = (): TeamTotals => ({ counts: { Submitted: 0, Approved: 0, Paid: 0, Rejected: 0 }, total: 0, approvedAmount: 0, paidAmount: 0 });

// Amounts are rounded to cents, so that floating point errors (0.1 + 0.2) do not reach the table
const round = (n: number) => Math.round(n * 100) / 100;

function add(target: TeamTotals, r: DepartmentSummary['rows'][number]) {
  target.counts.Submitted += r.submittedCount;
  target.counts.Approved += r.approvedCount;
  target.counts.Paid += r.paidCount;
  target.counts.Rejected += r.rejectedCount;
  target.total = round(target.total + r.totalAmount);
  target.approvedAmount = round(target.approvedAmount + r.approvedAmount);
  target.paidAmount = round(target.paidAmount + r.paidAmount);
}

/** The amounts of January–December for the strips at the top. */
export function teamMonths(summary: DepartmentSummary): number[] {
  const months = Array<number>(12).fill(0);
  for (const r of summary.rows) months[r.month - 1] = round((months[r.month - 1] ?? 0) + r.totalAmount);
  return months;
}

/** The server sends a row for each person and month; here they become one row a person, for a month (1–12) or the whole year (null). */
export function teamReport(summary: DepartmentSummary, month: number | null): TeamReport {
  const people = new Map<number, TeamRow>();
  const all = nothing();
  for (const r of summary.rows) {
    if (month !== null && r.month !== month) continue;
    const row = people.get(r.employeeId) ?? { employeeId: r.employeeId, employeeName: r.employeeName, ...nothing() };
    people.set(r.employeeId, row);
    add(row, r);
    add(all, r);
  }
  return { rows: [...people.values()].sort((a, b) => a.employeeName.localeCompare(b.employeeName, 'lt')), all };
}
