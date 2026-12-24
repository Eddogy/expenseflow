import { categoryLabel } from '../../lib/labels.ts';
import { fold } from '../../lib/text.ts';
import type { ExpenseCategory, ExpenseStatus } from '../../api/types.ts';

// Search, filters and sorting of expenses in the browser: a pure function, so it is easy to test.

/** What has to be known about an expense to search and filter it. The employee fields are optional: "My expenses" does not have them. */
export interface FilterableExpense {
  id: number;
  expenseDate: string;
  amount: number;
  status: ExpenseStatus;
  category: ExpenseCategory;
  description: string;
  vendorId: number | null; // none for a per diem
  vendorName: string;
  projectId: number;
  projectCode: string;
  projectName: string;
  receiptNumber: string;
  employeeId?: number;
  employeeName?: string;
}

export type ExpenseSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc' | 'employee' | 'employee_desc';

const sortValues: readonly ExpenseSort[] = ['date_desc', 'date_asc', 'amount_desc', 'amount_asc', 'employee', 'employee_desc'];

/** A type guard: is the text a real sort name (an address can contain anything)? */
export function isSort(value: string): value is ExpenseSort {
  return sortValues.some((v) => v === value);
}

export type SortColumn = 'date' | 'amount' | 'employee';
type Direction = 'asc' | 'desc';

const sortParts: Record<ExpenseSort, { column: SortColumn; direction: Direction }> = {
  date_desc: { column: 'date', direction: 'desc' },
  date_asc: { column: 'date', direction: 'asc' },
  amount_desc: { column: 'amount', direction: 'desc' },
  amount_asc: { column: 'amount', direction: 'asc' },
  employee: { column: 'employee', direction: 'asc' },
  employee_desc: { column: 'employee', direction: 'desc' },
};

// The first click: the newest dates first, the largest amount first, names A–Z
const firstSort: Record<SortColumn, ExpenseSort> = { date: 'date_desc', amount: 'amount_desc', employee: 'employee' };
const flipped: Record<ExpenseSort, ExpenseSort> = {
  date_desc: 'date_asc',
  date_asc: 'date_desc',
  amount_desc: 'amount_asc',
  amount_asc: 'amount_desc',
  employee: 'employee_desc',
  employee_desc: 'employee',
};

/** The current direction for this column (null – sorted by another one). It decides the arrow in the header. */
export function sortDirection(sort: ExpenseSort, column: SortColumn): Direction | null {
  const parts = sortParts[sort];
  return parts.column === column ? parts.direction : null;
}

/** How the list will be sorted after a click on this header. */
export function nextSort(sort: ExpenseSort, column: SortColumn): ExpenseSort {
  return sortParts[sort].column === column ? flipped[sort] : firstSort[column];
}

export interface ExpenseFilters {
  search: string; // the searched text (see matches below: number, vendor, employee, project, document no., category…)
  status: ExpenseStatus | ''; // '' – all statuses
  employeeId: number | null; // null – all employees
  vendorId: number | null;
  projectId: number | null;
  from: string; // the date "from" (yyyy-MM-dd) or ''
  to: string; // the date "to" or ''
  sort: ExpenseSort;
}

export const emptyFilters: ExpenseFilters = {
  search: '',
  status: '',
  employeeId: null,
  vendorId: null,
  projectId: null,
  from: '',
  to: '',
  sort: 'date_desc',
};

/** How many filters are on (sorting does not count). Shown on the "Clear filters (3)" button. */
export function countActiveFilters(f: ExpenseFilters): number {
  const active = [f.search.trim() !== '', f.status !== '', f.employeeId !== null, f.vendorId !== null, f.projectId !== null, f.from !== '', f.to !== ''];
  return active.filter(Boolean).length;
}

/** How many expenses each status has: the numbers of the status tabs ("Submitted 28"). */
export function countByStatus(items: readonly { status: ExpenseStatus }[]): Record<ExpenseStatus, number> {
  const counts: Record<ExpenseStatus, number> = { Submitted: 0, Approved: 0, Rejected: 0, Paid: 0 };
  for (const e of items) counts[e.status] += 1;
  return counts;
}

// Searched in: number, vendor, description, employee, project, document no. and category
function haystack(e: FilterableExpense): string {
  return fold([`#${e.id}`, e.vendorName, e.description, e.employeeName ?? '', e.projectCode, e.projectName, e.receiptNumber, categoryLabel(e.category)].join(' '));
}

// "#63" is an exact number (otherwise "#6" would find #63 too), and "12,40" is an exact amount: that is what the bank shows.
// The server searches by the same rules for the mobile app (ExpenseSearch.cs)
function matches(e: FilterableExpense, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return e.id === Number(token.slice(1));
  if (/^\d+[.,]\d{1,2}$/.test(token)) return e.amount === Number(token.replace(',', '.'));
  return text.includes(token);
}

export function filterExpenses<T extends FilterableExpense>(items: readonly T[], f: ExpenseFilters): T[] {
  // All words must be found (AND), in any order
  const tokens = fold(f.search).split(/\s+/).filter((t) => t !== '');

  const result = items.filter((e) => {
    if (tokens.length > 0) {
      const text = haystack(e);
      if (!tokens.every((t) => matches(e, text, t))) return false;
    }
    return (
      (f.status === '' || e.status === f.status) &&
      (f.employeeId === null || e.employeeId === f.employeeId) &&
      (f.vendorId === null || e.vendorId === f.vendorId) &&
      (f.projectId === null || e.projectId === f.projectId) &&
      // ISO dates can be compared as text
      (f.from === '' || e.expenseDate >= f.from) &&
      (f.to === '' || e.expenseDate <= f.to)
    );
  });

  return result.sort((a, b) => {
    switch (f.sort) {
      case 'date_asc':
        return a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id;
      case 'amount_desc':
        return b.amount - a.amount || b.id - a.id;
      case 'amount_asc':
        return a.amount - b.amount || a.id - b.id;
      case 'employee':
        // By surname, then by name and date
        return surnameFirst(a.employeeName ?? '').localeCompare(surnameFirst(b.employeeName ?? ''), 'lt') || b.expenseDate.localeCompare(a.expenseDate);
      case 'employee_desc':
        return surnameFirst(b.employeeName ?? '').localeCompare(surnameFirst(a.employeeName ?? ''), 'lt') || b.expenseDate.localeCompare(a.expenseDate);
      case 'date_desc':
        return b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id;
    }
  });
}

// "Agnė Kavaliauskienė" → "Kavaliauskienė Agnė": the surname (the last word) goes first when sorting.
function surnameFirst(fullName: string): string {
  const space = fullName.lastIndexOf(' ');
  return space === -1 ? fullName : `${fullName.slice(space + 1)} ${fullName.slice(0, space)}`;
}
