import type { PaymentItem } from '../../api/types.ts';
import { fold } from '../../lib/text.ts';

// Search, filters and sorting of "Payments", done in the browser (the list is not large).

export type PaymentSort = 'oldest' | 'newest' | 'amountDesc' | 'amountAsc';

export interface PaymentFilters {
  search: string; // No., employee, IBAN, vendor, project, who approved
  employeeId: number | null;
  payableOnly: boolean; // only those THIS accountant may pay (not their own and not the ones they approved)
  warningsOnly: boolean;
  sort: PaymentSort;
}

export const emptyPaymentFilters: PaymentFilters = { search: '', employeeId: null, payableOnly: false, warningsOnly: false, sort: 'oldest' };

// The IBAN is stored without spaces, so that "LT12 1000" and "LT121000" find the same
function haystack(p: PaymentItem): string {
  return fold([`#${p.id}`, p.employeeName, p.iban, p.vendorName, p.projectCode, p.approverName ?? ''].join(' '));
}

// "#63" is an exact number (otherwise "#6" would find #63 too); other words match a part of the text
function matches(p: PaymentItem, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return p.id === Number(token.slice(1));
  return text.includes(token);
}

// When equal (the same date or amount), by number, so that the order does not jump
const comparers: Record<PaymentSort, (a: PaymentItem, b: PaymentItem) => number> = {
  oldest: (a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id, // the oldest first: that employee has waited for the money the longest
  newest: (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id,
  amountDesc: (a, b) => b.amount - a.amount || a.id - b.id,
  amountAsc: (a, b) => a.amount - b.amount || a.id - b.id,
};

export function filterPayments(items: readonly PaymentItem[], f: PaymentFilters): PaymentItem[] {
  // Spaces in an IBAN do not matter: the search is split into words by spaces, and the IBAN text has none
  const tokens = fold(f.search).split(/\s+/).filter((t) => t !== '');
  return items
    .filter((p) => {
      if (tokens.length > 0) {
        const text = haystack(p);
        if (!tokens.every((t) => matches(p, text, t))) return false;
      }
      return (
        (f.employeeId === null || p.employeeId === f.employeeId) &&
        (!f.payableOnly || p.canPay) &&
        (!f.warningsOnly || p.warnings.length > 0)
      );
    })
    .sort(comparers[f.sort]);
}

/** How many filters are on (sorting is not a filter). Shown on the "Filters" button on a phone. */
export function countPaymentFilters(f: PaymentFilters): number {
  return [f.search.trim() !== '', f.employeeId !== null, f.payableOnly, f.warningsOnly].filter(Boolean).length;
}

/** The amount in cents (whole numbers), because 0.1 + 0.2 is not equal to 0.3 in a computer. */
export function totalCents(items: readonly PaymentItem[]): number {
  return items.reduce((sum, p) => sum + Math.round(p.amount * 100), 0);
}
