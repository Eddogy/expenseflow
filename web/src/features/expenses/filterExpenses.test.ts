import { describe, expect, it } from 'vitest';
import { emptyFilters, filterExpenses, type FilterableExpense } from './filterExpenses.ts';

const expense = (change: Partial<FilterableExpense>): FilterableExpense => ({
  id: 1,
  expenseDate: '2026-09-10',
  amount: 12.4,
  status: 'Submitted',
  category: 'Meals',
  description: 'Lunch with a client',
  vendorId: 1,
  vendorName: 'Šaltupio kavinė, UAB',
  projectId: 1,
  projectCode: 'PRJ-2026-001',
  projectName: 'Warehouse',
  receiptNumber: '190/098',
  ...change,
});

const items = [expense({ id: 6 }), expense({ id: 63, amount: 112.4, vendorName: 'Kelio degalai, UAB', receiptNumber: '124' }), expense({ id: 7, amount: 5, status: 'Paid', vendorName: 'Ridvo OÜ' })];
const found = (search: string) => filterExpenses(items, { ...emptyFilters, search }).map((e) => e.id).sort((a, b) => a - b);

// The server searches "My expenses" by the same rules (ExpenseSearch.cs), so the website and the app find the same.
describe('filterExpenses: search', () => {
  it('ignores Lithuanian letters and the order of the words', () => {
    expect(found('kavine saltupio')).toEqual([6]);
  });

  it('takes "#6" as the number of the expense, not as a part of "#63"', () => {
    expect(found('#6')).toEqual([6]);
  });

  it('takes an amount with cents exactly, with a comma or a full stop', () => {
    expect(found('12,40')).toEqual([6]);
    expect(found('12.4')).toEqual([6]);
    expect(found('112,40')).toEqual([63]);
  });

  it('needs every word to match', () => {
    expect(found('kelio kavine')).toEqual([]);
  });
});
