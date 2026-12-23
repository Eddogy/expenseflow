import type { DepartmentSummary, DepartmentSummaryRow, ExpenseStatus } from '../../api/types.ts';

/** How many expenses each status has. */
export type StatusCounts = Record<ExpenseStatus, number>;

export interface PivotRow {
  employeeId: number;
  employeeName: string;
  /** The amounts of 12 months without rejected ones (index 0 is January). */
  months: number[];
  total: number;
  counts: StatusCounts;
  /** The approved but unpaid amount and the paid amount. */
  approvedAmount: number;
  paidAmount: number;
}

export interface Pivot {
  rows: PivotRow[];
  monthTotals: number[];
  grandTotal: number;
  counts: StatusCounts;
  approvedAmount: number;
  paidAmount: number;
}

const noCounts = (): StatusCounts => ({ Submitted: 0, Approved: 0, Paid: 0, Rejected: 0 });

function addCounts(target: StatusCounts, r: DepartmentSummaryRow) {
  target.Submitted += r.submittedCount;
  target.Approved += r.approvedCount;
  target.Paid += r.paidCount;
  target.Rejected += r.rejectedCount;
}

/**
 * The team report: rows "employee + month" from the server → a table "employees × months",
 * and for each employee and the whole team the counts by status and the approved and paid amounts.
 */
export function pivotByEmployee(summary: DepartmentSummary): Pivot {
  const byEmployee = new Map<number, PivotRow>();
  const monthTotals = Array<number>(12).fill(0);
  const counts = noCounts();

  for (const r of summary.rows) {
    let row = byEmployee.get(r.employeeId);
    if (!row) {
      row = {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        months: Array<number>(12).fill(0),
        total: 0,
        counts: noCounts(),
        approvedAmount: 0,
        paidAmount: 0,
      };
      byEmployee.set(r.employeeId, row);
    }
    const index = r.month - 1;
    row.months[index] = (row.months[index] ?? 0) + r.totalAmount;
    row.total += r.totalAmount;
    row.approvedAmount += r.approvedAmount;
    row.paidAmount += r.paidAmount;
    addCounts(row.counts, r);
    addCounts(counts, r);
    monthTotals[index] = (monthTotals[index] ?? 0) + r.totalAmount;
  }

  const rows = [...byEmployee.values()].sort((a, b) => a.employeeName.localeCompare(b.employeeName, 'lt'));
  // Amounts are rounded to cents, so that floating point errors (0.1 + 0.2) do not reach the table.
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    rows: rows.map((r) => ({
      ...r,
      months: r.months.map(round),
      total: round(r.total),
      approvedAmount: round(r.approvedAmount),
      paidAmount: round(r.paidAmount),
    })),
    monthTotals: monthTotals.map(round),
    grandTotal: round(monthTotals.reduce((a, b) => a + b, 0)),
    counts,
    approvedAmount: round(rows.reduce((sum, r) => sum + r.approvedAmount, 0)),
    paidAmount: round(rows.reduce((sum, r) => sum + r.paidAmount, 0)),
  };
}
