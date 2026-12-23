import { describe, expect, it } from 'vitest';
import type { ApprovalQueueItem } from '../../api/types.ts';
import { countQueueFilters, emptyQueueFilters, filterQueue } from './filterQueue.ts';

// Tests of the search, filters and sorting of the approval queue (no browser, only the function)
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
  it('without filters: everything, oldest first', () => {
    expect(ids(filterQueue(items, emptyQueueFilters))).toEqual([63, 32, 78, 6]);
  });

  it('searches without diacritics and by several words', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: 'kavaliauskiene radisson' }))).toEqual([63]);
  });

  it('"#6" is the exact number and does not find #63', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: '#6' }))).toEqual([6]);
  });

  it('employee, project, category and only with warnings', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, employeeId: 11 }))).toEqual([78, 6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, project: 'PRJ-02' }))).toEqual([78]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, category: 'Meals' }))).toEqual([6]);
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
