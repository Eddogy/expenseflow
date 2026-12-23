import { describe, expect, it } from 'vitest';
import type { DepartmentSummaryRow } from '../../api/types.ts';
import { pivotByEmployee } from './pivot.ts';

const row = (r: Partial<DepartmentSummaryRow> & Pick<DepartmentSummaryRow, 'employeeId' | 'employeeName' | 'month'>) => ({
  submittedCount: 0,
  approvedCount: 0,
  paidCount: 0,
  rejectedCount: 0,
  totalAmount: 0,
  approvedAmount: 0,
  paidAmount: 0,
  ...r,
});

describe('pivotByEmployee', () => {
  const pivot = pivotByEmployee({
    year: 2026,
    totalAmount: 10.3,
    approvedAmount: 0.1,
    paidAmount: 10.2,
    rows: [
      row({ employeeId: 2, employeeName: 'Rimkutė Greta', month: 1, approvedCount: 1, totalAmount: 0.1, approvedAmount: 0.1 }),
      row({ employeeId: 1, employeeName: 'Jankauskas Paulius', month: 1, paidCount: 2, rejectedCount: 1, totalAmount: 10, paidAmount: 10 }),
      row({ employeeId: 2, employeeName: 'Rimkutė Greta', month: 3, paidCount: 1, submittedCount: 1, totalAmount: 0.2, paidAmount: 0.2 }),
    ],
  });

  it('adds up amounts by employee and month', () => {
    expect(pivot.rows.map((r) => r.employeeName)).toEqual(['Jankauskas Paulius', 'Rimkutė Greta']);
    expect(pivot.rows[1]?.total).toBe(0.3); // without the floating point error of 0.1 + 0.2
    expect(pivot.monthTotals[0]).toBe(10.1);
    expect(pivot.grandTotal).toBe(10.3);
  });

  it('counts by status and keeps approved amounts apart from paid ones', () => {
    expect(pivot.rows[1]?.counts).toEqual({ Submitted: 1, Approved: 1, Paid: 1, Rejected: 0 });
    expect(pivot.counts).toEqual({ Submitted: 1, Approved: 1, Paid: 3, Rejected: 1 });
    expect(pivot.approvedAmount).toBe(0.1);
    expect(pivot.paidAmount).toBe(10.2);
  });
});
