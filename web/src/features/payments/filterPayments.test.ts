import { describe, expect, it } from 'vitest';
import type { PaymentItem } from '../../api/types.ts';
import { countPaymentFilters, emptyPaymentFilters, filterPayments, totalCents } from './filterPayments.ts';

// Tests of the search, filters and sorting of "Payments" (no browser, only the function)
const item = (over: Partial<PaymentItem>): PaymentItem => ({
  id: 1,
  expenseDate: '2026-11-20',
  employeeId: 10,
  employeeName: 'Agnė Kavaliauskienė',
  iban: 'LT121000011101001000',
  vendorName: 'Ibis Kaunas Centre',
  projectCode: 'PRJ-01',
  amount: 100,
  approverName: 'Eglė Petrauskienė',
  approvedAt: '2026-11-21T10:00:00Z',
  canPay: true,
  warnings: [],
  transferSentAt: null,
  rowVersion: 'AAAAAAAAB9E=',
  ...over,
});

const items = [
  item({ id: 32, amount: 0.1 }),
  item({ id: 63, expenseDate: '2026-11-18', amount: 0.2, canPay: false }),
  item({ id: 6, expenseDate: '2026-11-26', employeeId: 11, employeeName: 'Paulius Jankauskas', iban: 'LT601010012345678901', amount: 42.6, warnings: [{ code: 'PossibleDuplicate', message: 'Possible duplicate' }] }),
];
const ids = (list: readonly PaymentItem[]) => list.map((p) => p.id);

describe('filterPayments', () => {
  it('without filters: everything, oldest first', () => {
    expect(ids(filterPayments(items, emptyPaymentFilters))).toEqual([63, 32, 6]);
  });

  it('searches by employee without diacritics, by part of the IBAN and by exact number', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'jankauskas' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'lt6010' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: '#6' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'petrauskiene' }))).toEqual([63, 32, 6]);
  });

  it('only those I can pay and only with warnings', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, payableOnly: true }))).toEqual([32, 6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, warningsOnly: true }))).toEqual([6]);
  });

  it('sorts by amount', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, sort: 'amountDesc' }))).toEqual([6, 63, 32]);
  });

  it('adds up in cents, without rounding errors', () => {
    expect(totalCents(items.slice(0, 2))).toBe(30); // 0.1 + 0.2 = 0.30 and not 0.30000000000000004
  });

  it('counts only filters, not the sorting', () => {
    expect(countPaymentFilters({ ...emptyPaymentFilters, sort: 'newest' })).toBe(0);
    expect(countPaymentFilters({ ...emptyPaymentFilters, employeeId: 11, payableOnly: true })).toBe(2);
  });
});
