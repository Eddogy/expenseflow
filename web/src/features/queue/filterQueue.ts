import type { ApprovalQueueItem, PaymentItem } from '../../api/types.ts';
import { categoryLabel } from '../../lib/labels.ts';
import { fold } from '../../lib/text.ts';

// Search, filters and sorting of the two queues, approvals and payments. Done in the browser: a queue is short.

export type QueueItem = ApprovalQueueItem | PaymentItem;
export type QueueSort = 'oldest' | 'newest' | 'amountDesc' | 'amountAsc';

export interface QueueFilters {
  search: string; // No., employee, vendor, project and what is special to the queue (haystack)
  employeeId: number | null;
  warningsOnly: boolean; // only with warnings (possible duplicate, budget exceeded…)
  sort: QueueSort;
}

export const emptyQueueFilters: QueueFilters = { search: '', employeeId: null, warningsOnly: false, sort: 'oldest' };

// The searched text without diacritics: "zukauskiene" finds "Žukauskienė".
// The IBAN is stored without spaces, and so are the words of the search, so "LT12 1000" is found too.
function haystack(i: QueueItem): string {
  const special = 'iban' in i ? [i.iban, i.approverName ?? ''] : [categoryLabel(i.category)];
  return fold([`#${i.id}`, i.employeeName, i.vendorName, i.projectCode, ...special].join(' '));
}

// "#63" is an exact number (otherwise "#6" would find #63 too); other words match a part of the text
function matches(i: QueueItem, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return i.id === Number(token.slice(1));
  return text.includes(token);
}

// Sorting rules. When equal (the same date or amount), by number, so that the order does not jump
const comparers: Record<QueueSort, (a: QueueItem, b: QueueItem) => number> = {
  oldest: (a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id, // the oldest first: they have waited the longest
  newest: (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id,
  amountDesc: (a, b) => b.amount - a.amount || a.id - b.id,
  amountAsc: (a, b) => a.amount - b.amount || a.id - b.id,
};

// The manager has asked something about it, so the employee has the turn
const waitsForAnswer = (i: QueueItem) => 'waitsForAnswer' in i && i.waitsForAnswer;

export function filterQueue<T extends QueueItem>(items: readonly T[], f: QueueFilters): T[] {
  // All words must be found, in any order: "agne ibis" finds Agnė's expense at the Ibis hotel
  const tokens = fold(f.search).split(/\s+/).filter((t) => t !== '');
  return items
    .filter((i) => {
      if (tokens.length > 0) {
        const text = haystack(i);
        if (!tokens.every((t) => matches(i, text, t))) return false;
      }
      return (f.employeeId === null || i.employeeId === f.employeeId) && (!f.warningsOnly || i.warnings.length > 0);
    })
    .sort((a, b) => Number(waitsForAnswer(a)) - Number(waitsForAnswer(b)) || comparers[f.sort](a, b)); // filter has already returned a new array
}

/** How many filters are on (sorting is not a filter). Shown on the "Filters" button on a phone. */
export function countQueueFilters(f: QueueFilters): number {
  return [f.search.trim() !== '', f.employeeId !== null, f.warningsOnly].filter(Boolean).length;
}

/** The sum in euros. Added up in cents (whole numbers), because 0.1 + 0.2 is not equal to 0.3 in a computer. */
export function totalAmount(items: readonly { amount: number }[]): number {
  return items.reduce((cents, i) => cents + Math.round(i.amount * 100), 0) / 100;
}

/** The expense to show after the one that was decided: the next in the list, at the end the one before it. */
export function nextInQueue(shown: readonly { id: number }[], decidedId: number): number | null {
  const at = shown.findIndex((i) => i.id === decidedId);
  return (shown[at + 1] ?? shown[at - 1])?.id ?? null;
}
