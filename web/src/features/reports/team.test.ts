import { describe, expect, it } from 'vitest';
import type { DepartmentSummaryRow } from '../../api/types.ts';
import { teamMonths, teamReport } from './team.ts';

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

const summary = {
  year: 2026,
  totalAmount: 10.3,
  approvedAmount: 0.1,
  paidAmount: 10.2,
  rows: [
    row({ employeeId: 2, employeeName: 'Rimkutė Greta', month: 1, approvedCount: 1, totalAmount: 0.1, approvedAmount: 0.1 }),
    row({ employeeId: 1, employeeName: 'Jankauskas Paulius', month: 1, paidCount: 2, rejectedCount: 1, totalAmount: 10, paidAmount: 10 }),
    row({ employeeId: 2, employeeName: 'Rimkutė Greta', month: 3, paidCount: 1, submittedCount: 1, totalAmount: 0.2, paidAmount: 0.2 }),
  ],
};

describe('teamReport', () => {
  it('adds up the year of each person', () => {
    const { rows, all } = teamReport(summary, null);
    expect(rows.map((r) => r.employeeName)).toEqual(['Jankauskas Paulius', 'Rimkutė Greta']);
    expect(rows[1]?.total).toBe(0.3); // without the floating point error of 0.1 + 0.2
    expect(rows[1]?.counts).toEqual({ Submitted: 1, Approved: 1, Paid: 1, Rejected: 0 });
    expect(all).toEqual({ counts: { Submitted: 1, Approved: 1, Paid: 3, Rejected: 1 }, total: 10.3, approvedAmount: 0.1, paidAmount: 10.2 });
  });

  it('shows only the chosen month', () => {
    const { rows, all } = teamReport(summary, 3);
    expect(rows.map((r) => r.employeeName)).toEqual(['Rimkutė Greta']); // the other person spent nothing in March
    expect(all.total).toBe(0.2);
  });
});

describe('teamMonths', () => {
  it('has an amount for each of the 12 months', () => {
    expect(teamMonths(summary)).toEqual([10.1, 0, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
