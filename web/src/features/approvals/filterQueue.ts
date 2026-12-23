import type { ApprovalQueueItem, ExpenseCategory } from '../../api/types.ts';
import { categoryLabel } from '../../lib/labels.ts';
import { fold } from '../../lib/text.ts';

// Search, filters and sorting of the approval queue, done in the browser (the queue is short).

export type QueueSort = 'oldest' | 'newest' | 'amountDesc' | 'amountAsc';

export interface QueueFilters {
  search: string; // No., employee, vendor, project, category
  employeeId: number | null;
  project: string; // project code ('' – all)
  category: ExpenseCategory | '';
  warningsOnly: boolean; // only with warnings (possible duplicate, budget exceeded…)
  sort: QueueSort;
}

export const emptyQueueFilters: QueueFilters = { search: '', employeeId: null, project: '', category: '', warningsOnly: false, sort: 'oldest' };

// The searched text without diacritics: "zukauskiene" finds "Žukauskienė"
function haystack(i: ApprovalQueueItem): string {
  return fold([`#${i.id}`, i.employeeName, i.vendorName, i.projectCode, categoryLabel(i.category)].join(' '));
}

// "#63" is an exact number (otherwise "#6" would find #63 too); other words match a part of the text
function matches(i: ApprovalQueueItem, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return i.id === Number(token.slice(1));
  return text.includes(token);
}

// Sorting rules. When equal (the same date or amount), by number, so that the order does not jump
const comparers: Record<QueueSort, (a: ApprovalQueueItem, b: ApprovalQueueItem) => number> = {
  oldest: (a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id, // the oldest first: they have waited the longest
  newest: (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id,
  amountDesc: (a, b) => b.amount - a.amount || a.id - b.id,
  amountAsc: (a, b) => a.amount - b.amount || a.id - b.id,
};

export function filterQueue(items: readonly ApprovalQueueItem[], f: QueueFilters): ApprovalQueueItem[] {
  // All words must be found, in any order: "agne ibis" finds Agnė's expense at the Ibis hotel
  const tokens = fold(f.search).split(/\s+/).filter((t) => t !== '');
  return items
    .filter((i) => {
      if (tokens.length > 0) {
        const text = haystack(i);
        if (!tokens.every((t) => matches(i, text, t))) return false;
      }
      return (
        (f.employeeId === null || i.employeeId === f.employeeId) &&
        (f.project === '' || i.projectCode === f.project) &&
        (f.category === '' || i.category === f.category) &&
        (!f.warningsOnly || i.warnings.length > 0)
      );
    })
    .sort(comparers[f.sort]); // filter has already returned a new array, so sort does not change the original list
}

/** How many filters are on (sorting is not a filter). Shown on the "Filters" button on a phone. */
export function countQueueFilters(f: QueueFilters): number {
  return [f.search.trim() !== '', f.employeeId !== null, f.project !== '', f.category !== '', f.warningsOnly].filter(Boolean).length;
}
