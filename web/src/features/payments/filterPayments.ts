import type { PaymentItem } from '../../api/types.ts';
import { fold } from '../../lib/text.ts';

// ============================================================================
// filterPayments.ts – „Apmokėjimų“ puslapio paieška, filtrai ir rikiavimas. Atskirai nuo puslapio, kad būtų galima
// ištestuoti be naršyklės. Filtruojama naršyklėje: laukiančių apmokėjimo – dešimtys, todėl rezultatas matomas iškart.
// ============================================================================

export type PaymentSort = 'oldest' | 'newest' | 'amountDesc' | 'amountAsc';

export interface PaymentFilters {
  search: string; // Nr., darbuotojas, IBAN, pardavėjas, projektas, kas patvirtino
  employeeId: number | null;
  payableOnly: boolean; // tik tos, kurias ŠIS buhalteris gali apmokėti (be savo ir paties patvirtintų – R11)
  warningsOnly: boolean;
  sort: PaymentSort;
}

export const emptyPaymentFilters: PaymentFilters = { search: '', employeeId: null, payableOnly: false, warningsOnly: false, sort: 'oldest' };

// IBAN įrašomas be tarpų, kad „LT12 1000“ ir „LT121000“ rastų tą patį
function haystack(p: PaymentItem): string {
  return fold([`#${p.id}`, p.employeeName, p.iban, p.vendorName, p.projectCode, p.approverName ?? ''].join(' '));
}

// „#63“ – tikslus numeris (kitaip „#6“ rastų ir #63); kiti žodžiai – teksto dalis
function matches(p: PaymentItem, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return p.id === Number(token.slice(1));
  return text.includes(token);
}

// Kai lygu (ta pati data ar suma) – pagal numerį, kad tvarka nešokinėtų
const comparers: Record<PaymentSort, (a: PaymentItem, b: PaymentItem) => number> = {
  oldest: (a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id, // seniausios pirmos – darbuotojas ilgiausiai laukia pinigų
  newest: (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id,
  amountDesc: (a, b) => b.amount - a.amount || a.id - b.id,
  amountAsc: (a, b) => a.amount - b.amount || a.id - b.id,
};

export function filterPayments(items: readonly PaymentItem[], f: PaymentFilters): PaymentItem[] {
  // Tarpai IBAN'e nesvarbūs: paieškos žodžiai skaidomi pagal tarpus, o IBAN tekste jų nėra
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

/** Kiek filtrų įjungta (rikiavimas – ne filtras). Rodoma ant telefono mygtuko „Filtrai“. */
export function countPaymentFilters(f: PaymentFilters): number {
  return [f.search.trim() !== '', f.employeeId !== null, f.payableOnly, f.warningsOnly].filter(Boolean).length;
}

/** Suma centais (sveikais skaičiais), nes 0,1 + 0,2 kompiuteryje nelygu 0,3. */
export function totalCents(items: readonly PaymentItem[]): number {
  return items.reduce((sum, p) => sum + Math.round(p.amount * 100), 0);
}
