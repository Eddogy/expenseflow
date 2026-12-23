import { describe, expect, it } from 'vitest';
import type { ApprovalQueueItem, PaymentItem } from '../../api/types.ts';
import { countQueueFilters, emptyQueueFilters, filterQueue, nextInQueue, totalAmount } from './filterQueue.ts';

// Tests of the search, filters and sorting of the queues (no browser, only the function)
const item = (over: Partial<ApprovalQueueItem>): ApprovalQueueItem => ({
  id: 1,
  expenseDate: '2026-11-20',
  employeeId: 10,
  employeeName: 'Agnė Kavaliauskienė',
  vendorName: 'Ibis Kaunas Centre',
  projectCode: 'PRJ-01',
  category: 'Accommodation',
  amount: 100,
  receiptCount: 1,
  warnings: [],
  waitingSince: '2026-11-20T08:00:00Z',
  reminded: false,
  waitsForAnswer: false,
  answer: null,
  rowVersion: 'AAAAAAAAB9E=', // the version of the expense; its value does not matter here
  ...over,
});

const items = [
  item({ id: 32 }),
  item({ id: 63, expenseDate: '2026-11-18', amount: 240, vendorName: 'Radisson Blu Kaunas' }),
  item({ id: 78, expenseDate: '2026-11-25', employeeId: 11, employeeName: 'Paulius Jankauskas', vendorName: 'Oktana, UAB', category: 'Fuel', projectCode: 'PRJ-02', amount: 12.34 }),
  item({ id: 6, expenseDate: '2026-11-26', employeeId: 11, employeeName: 'Paulius Jankauskas', vendorName: 'Caffeine', category: 'Meals', amount: 11.2, warnings: [{ code: 'PossibleDuplicate', message: 'Possible duplicate' }] }),
];
const ids = (list: readonly ApprovalQueueItem[]) => list.map((i) => i.id);

describe('filterQueue', () => {
  it('puts the ones that wait for an answer after the others', () => {
    const list = [item({ id: 1, expenseDate: '2026-11-01', waitsForAnswer: true }), item({ id: 2, expenseDate: '2026-11-09' })];
    expect(ids(filterQueue(list, emptyQueueFilters))).toEqual([2, 1]);
  });

  it('without filters: everything, oldest first', () => {
    expect(ids(filterQueue(items, emptyQueueFilters))).toEqual([63, 32, 78, 6]);
  });

  it('searches without diacritics and by several words', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: 'kavaliauskiene radisson' }))).toEqual([63]);
  });

  it('"#6" is the exact number and does not find #63', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: '#6' }))).toEqual([6]);
  });

  it('the search also knows the project and the category', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: 'prj-02' }))).toEqual([78]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: 'meals' }))).toEqual([6]);
  });

  it('employee and only with warnings', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, employeeId: 11 }))).toEqual([78, 6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, warningsOnly: true }))).toEqual([6]);
  });

  it('sorts by amount', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, sort: 'amountDesc' }))).toEqual([63, 32, 78, 6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, sort: 'amountAsc' }))).toEqual([6, 78, 32, 63]);
  });

  it('counts only filters, not the sorting', () => {
    expect(countQueueFilters({ ...emptyQueueFilters, sort: 'newest' })).toBe(0);
    expect(countQueueFilters({ ...emptyQueueFilters, search: 'x', warningsOnly: true })).toBe(2);
  });
});

describe('filterQueue of payments', () => {
  const payment: PaymentItem = {
    id: 32,
    expenseDate: '2026-11-20',
    employeeId: 11,
    employeeName: 'Paulius Jankauskas',
    iban: 'LT601010012345678901',
    vendorName: 'Ibis Kaunas Centre',
    projectCode: 'PRJ-01',
    amount: 0.1,
    approverName: 'Eglė Petrauskienė',
    approvedAt: '2026-11-21T10:00:00Z',
    canPay: true,
    warnings: [],
    lastRefusal: null,
    rowVersion: 'AAAAAAAAB9E=',
  };

  it('the search knows a part of the IBAN, with spaces too, and who approved', () => {
    for (const search of ['lt6010', 'LT60 1010', 'petrauskiene']) expect(filterQueue([payment], { ...emptyQueueFilters, search })).toHaveLength(1);
    expect(filterQueue([payment], { ...emptyQueueFilters, search: 'lt99' })).toHaveLength(0);
  });
});

describe('totalAmount', () => {
  it('adds up in cents, without rounding errors', () => {
    expect(totalAmount([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3); // and not 0.30000000000000004
  });
});

describe('nextInQueue', () => {
  it('goes to the next expense, and from the last one back to the one before', () => {
    expect(nextInQueue(items, 63)).toBe(78);
    expect(nextInQueue(items, 6)).toBe(78);
    expect(nextInQueue(items.slice(0, 1), 32)).toBeNull(); // the last one: the queue is empty
  });
});
