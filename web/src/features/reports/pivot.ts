import type { DepartmentSummary, DepartmentSummaryRow, ExpenseStatus } from '../../api/types.ts';

/** Išlaidų kiekiai pagal būsenas. */
export type StatusCounts = Record<ExpenseStatus, number>;

export interface PivotRow {
  employeeId: number;
  employeeName: string;
  /** 12 mėnesių sumos be atmestų (indeksas 0 – sausis). */
  months: number[];
  total: number;
  counts: StatusCounts;
  /** Patvirtinta, bet dar neapmokėta suma ir apmokėta suma. */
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

const noCounts = (): StatusCounts => ({ Pateikta: 0, Patvirtinta: 0, Apmoketa: 0, Atmesta: 0 });

function addCounts(target: StatusCounts, r: DepartmentSummaryRow) {
  target.Pateikta += r.submittedCount;
  target.Patvirtinta += r.approvedCount;
  target.Apmoketa += r.paidCount;
  target.Atmesta += r.rejectedCount;
}

/**
 * Skyriaus suvestinė: serverio eilutės „darbuotojas + mėnuo“ → lentelė „darbuotojai × mėnesiai“,
 * o kiekvienam darbuotojui ir visam skyriui – kiekiai pagal būsenas ir patvirtintos bei apmokėtos sumos.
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
  // Sumos apvalinamos iki centų, kad slankiojo kablelio paklaidos (0,1 + 0,2) nepatektų į lentelę.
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
