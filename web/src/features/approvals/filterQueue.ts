import type { ApprovalQueueItem, ExpenseCategory } from '../../api/types.ts';
import { categoryLabels } from '../../lib/labels.ts';
import { fold } from '../../lib/text.ts';

// ============================================================================
// filterQueue.ts – tvirtinimo eilės paieška, filtrai ir rikiavimas. Atskirai nuo puslapio, kad būtų galima ištestuoti
// be naršyklės. Filtruojama naršyklėje: eilėje tik vieno vadovo laukiančios išlaidos (dešimtys, ne tūkstančiai),
// todėl rezultatas matomas iškart, be naujos užklausos serveriui.
// ============================================================================

export type QueueSort = 'oldest' | 'newest' | 'amountDesc' | 'amountAsc';

export interface QueueFilters {
  search: string; // Nr., darbuotojas, pardavėjas, projektas, kategorija
  employeeId: number | null;
  project: string; // projekto kodas ('' – visi)
  category: ExpenseCategory | '';
  warningsOnly: boolean; // tik su įspėjimais (galimas dublikatas, viršytas biudžetas…)
  sort: QueueSort;
}

export const emptyQueueFilters: QueueFilters = { search: '', employeeId: null, project: '', category: '', warningsOnly: false, sort: 'oldest' };

// Viskas, ką vadovas gali prisiminti apie išlaidą, viename tekste (be diakritikų: „zukauskiene“ randa „Žukauskienė“)
function haystack(i: ApprovalQueueItem): string {
  return fold([`#${i.id}`, i.employeeName, i.vendorName, i.projectCode, categoryLabels[i.category]].join(' '));
}

// „#63“ – tikslus numeris (kitaip „#6“ rastų ir #63); kiti žodžiai – teksto dalis
function matches(i: ApprovalQueueItem, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return i.id === Number(token.slice(1));
  return text.includes(token);
}

// Rikiavimo taisyklės. Kai lygu (ta pati data ar suma) – pagal numerį, kad tvarka nešokinėtų
const comparers: Record<QueueSort, (a: ApprovalQueueItem, b: ApprovalQueueItem) => number> = {
  oldest: (a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id, // seniausios pirmos – ilgiausiai laukia
  newest: (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id,
  amountDesc: (a, b) => b.amount - a.amount || a.id - b.id,
  amountAsc: (a, b) => a.amount - b.amount || a.id - b.id,
};

export function filterQueue(items: readonly ApprovalQueueItem[], f: QueueFilters): ApprovalQueueItem[] {
  // Visi paieškos žodžiai turi rastis (bet kokia tvarka): „agne ibis“ randa Agnės išlaidą Ibis viešbutyje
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
    .sort(comparers[f.sort]); // filter jau grąžino naują masyvą, todėl sort originalaus sąrašo nekeičia
}

/** Kiek filtrų įjungta (rikiavimas – ne filtras). Rodoma ant telefono mygtuko „Filtrai“. */
export function countQueueFilters(f: QueueFilters): number {
  return [f.search.trim() !== '', f.employeeId !== null, f.project !== '', f.category !== '', f.warningsOnly].filter(Boolean).length;
}
