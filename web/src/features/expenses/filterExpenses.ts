import { categoryLabels } from '../../lib/labels.ts';
import { fold } from '../../lib/text.ts';
import type { ExpenseCategory, ExpenseStatus } from '../../api/types.ts';

// Išlaidų paieška, filtravimas ir rikiavimas naršyklėje – gryna funkcija, todėl lengvai testuojama.

/** Ką reikia žinoti apie išlaidą, kad ją būtų galima ieškoti ir filtruoti. Darbuotojo laukai neprivalomi: „Mano išlaidose“ jų nėra. */
export interface FilterableExpense {
  id: number;
  expenseDate: string;
  amount: number;
  status: ExpenseStatus;
  category: ExpenseCategory;
  description: string;
  vendorId: number;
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

/** Tipo „sargas“: ar tekstas yra tikras rikiavimo pavadinimas (adresas gali pateikti bet ką). */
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

// Pirmas paspaudimas: data – naujausios viršuje, suma – didžiausia, vardai – A–Z
const firstSort: Record<SortColumn, ExpenseSort> = { date: 'date_desc', amount: 'amount_desc', employee: 'employee' };
const flipped: Record<ExpenseSort, ExpenseSort> = {
  date_desc: 'date_asc',
  date_asc: 'date_desc',
  amount_desc: 'amount_asc',
  amount_asc: 'amount_desc',
  employee: 'employee_desc',
  employee_desc: 'employee',
};

/** Kuria kryptimi dabar rikiuojama pagal šį stulpelį (null – rikiuojama pagal kitą stulpelį). Rodoma antraštės rodyklė. */
export function sortDirection(sort: ExpenseSort, column: SortColumn): Direction | null {
  const parts = sortParts[sort];
  return parts.column === column ? parts.direction : null;
}

/** Koks rikiavimas bus paspaudus šio stulpelio antraštę. */
export function nextSort(sort: ExpenseSort, column: SortColumn): ExpenseSort {
  return sortParts[sort].column === column ? flipped[sort] : firstSort[column];
}

export interface ExpenseFilters {
  search: string; // paieškos tekstas (žr. matches žemiau: numeris, pardavėjas, darbuotojas, projektas, kvito Nr., kategorija…)
  status: ExpenseStatus | ''; // '' – visos būsenos
  employeeId: number | null; // null – visi darbuotojai
  vendorId: number | null;
  projectId: number | null;
  from: string; // data „nuo“ (yyyy-MM-dd) arba ''
  to: string; // data „iki“ arba ''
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

/** Kiek filtrų įjungta (rikiavimas filtru nelaikomas). Rodoma ant mygtuko „Išvalyti filtrus (3)“. */
export function countActiveFilters(f: ExpenseFilters): number {
  const active = [f.search.trim() !== '', f.status !== '', f.employeeId !== null, f.vendorId !== null, f.projectId !== null, f.from !== '', f.to !== ''];
  return active.filter(Boolean).length;
}

/** Kiek išlaidų kiekvienoje būsenoje – skaičiai būsenų skirtukams („Pateikta 28“). */
export function countByStatus(items: readonly { status: ExpenseStatus }[]): Record<ExpenseStatus, number> {
  const counts: Record<ExpenseStatus, number> = { Pateikta: 0, Patvirtinta: 0, Atmesta: 0, Apmoketa: 0 };
  for (const e of items) counts[e.status] += 1;
  return counts;
}

// Ieškoma numeryje, pardavėjuje, aprašyme, darbuotojuje, projekte, dokumento Nr. ir kategorijoje
function haystack(e: FilterableExpense): string {
  return fold([`#${e.id}`, e.vendorName, e.description, e.employeeName ?? '', e.projectCode, e.projectName, e.receiptNumber, categoryLabels[e.category]].join(' '));
}

// „#63“ – tikslus numeris (kitaip „#6“ rastų ir #63)
function matches(e: FilterableExpense, text: string, token: string): boolean {
  if (/^#\d+$/.test(token)) return e.id === Number(token.slice(1));
  return text.includes(token);
}

export function filterExpenses<T extends FilterableExpense>(items: readonly T[], f: ExpenseFilters): T[] {
  // Visi žodžiai turi rastis (AND), bet kokia tvarka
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
      // ISO datos palyginamos kaip tekstas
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
        // Pagal pavardę, tada vardą ir datą
        return surnameFirst(a.employeeName ?? '').localeCompare(surnameFirst(b.employeeName ?? ''), 'lt') || b.expenseDate.localeCompare(a.expenseDate);
      case 'employee_desc':
        return surnameFirst(b.employeeName ?? '').localeCompare(surnameFirst(a.employeeName ?? ''), 'lt') || b.expenseDate.localeCompare(a.expenseDate);
      case 'date_desc':
        return b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id;
    }
  });
}

// „Agnė Kavaliauskienė“ → „Kavaliauskienė Agnė“: pavardė (paskutinis žodis) rikiuojant eina pirma.
function surnameFirst(fullName: string): string {
  const space = fullName.lastIndexOf(' ');
  return space === -1 ? fullName : `${fullName.slice(space + 1)} ${fullName.slice(0, space)}`;
}
