import { useSearchParams } from 'react-router';
import { parseIso } from '../../lib/dates.ts';
import { isStatus } from '../../lib/labels.ts';
import { readPageSize } from '../../lib/pagination.ts';
import { emptyFilters, isSort, type ExpenseFilters } from './filterExpenses.ts';

// Sąrašo filtrai ir puslapis laikomi adrese: išlieka perkrovus, veikia „Atgal“, galima pasidalinti nuoroda.
// Kiekviena adreso reikšmė tikrinama (leidžiami sąrašai, regex, tikros datos); netinkama ignoruojama.

/** Kokie numeriai šiame sąraše egzistuoja (kad adrese įrašytas neegzistuojantis darbuotojas ar projektas būtų ignoruotas). */
export interface ListIds {
  employees: ReadonlySet<number>;
  vendors: ReadonlySet<number>;
  projects: ReadonlySet<number>;
}

/** Kiek išlaidų puslapyje pagal nutylėjimą (žmogus gali pasirinkti kitą: ?size=25). */
export const EXPENSE_PAGE_SIZE = 50;

export interface ListState {
  filters: ExpenseFilters;
  page: number;
  pageSize: number;
}

const positiveInteger = /^[1-9][0-9]{0,8}$/; // be pliuso, nulio priekyje, eksponentės („1e2“, „007“) – kaip lib/params.ts

function readId(value: string | null, valid: ReadonlySet<number>): number | null {
  if (value === null || !positiveInteger.test(value)) return null;
  const id = Number(value);
  return valid.has(id) ? id : null;
}

// Tik tikra data („2026-02-30“ – ne)
function readDate(value: string | null): string {
  return value !== null && parseIso(value) !== null ? value : '';
}

/** Adreso parametrai → filtrai ir puslapis (gryna funkcija). */
export function parseListState(params: URLSearchParams, ids: ListIds): ListState {
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? '';
  const page = params.get('page') ?? '';
  return {
    filters: {
      search: (params.get('q') ?? '').slice(0, 100),
      status: isStatus(status) ? status : '',
      employeeId: readId(params.get('employee'), ids.employees),
      vendorId: readId(params.get('vendor'), ids.vendors),
      projectId: readId(params.get('project'), ids.projects),
      from: readDate(params.get('from')),
      to: readDate(params.get('to')),
      sort: isSort(sort) ? sort : emptyFilters.sort,
    },
    page: /^[1-9][0-9]{0,3}$/.test(page) ? Number(page) : 1,
    pageSize: readPageSize(params.get('size'), EXPENSE_PAGE_SIZE),
  };
}

/** Filtrai ir puslapis → adreso parametrai. Numatytosios reikšmės nerašomos, todėl nefiltruotas sąrašas turi švarų adresą. */
export function toSearchParams({ filters: f, page, pageSize }: ListState): URLSearchParams {
  const params = new URLSearchParams();
  if (f.search.trim() !== '') params.set('q', f.search);
  if (f.status !== '') params.set('status', f.status);
  if (f.employeeId !== null) params.set('employee', String(f.employeeId));
  if (f.vendorId !== null) params.set('vendor', String(f.vendorId));
  if (f.projectId !== null) params.set('project', String(f.projectId));
  if (f.from !== '') params.set('from', f.from);
  if (f.to !== '') params.set('to', f.to);
  if (f.sort !== emptyFilters.sort) params.set('sort', f.sort);
  if (page > 1) params.set('page', String(page));
  if (pageSize !== EXPENSE_PAGE_SIZE) params.set('size', String(pageSize));
  return params;
}

/**
 * Sąrašo būsena iš adreso: update() keičia filtrus ir grąžina į 1 puslapį, setPage(), clear().
 * replace: true – filtrų keitimas nekuria naujų „Atgal“ žingsnių.
 */
export function useExpenseListState(ids: ListIds) {
  const [params, setParams] = useSearchParams();
  const { filters, page, pageSize } = parseListState(params, ids);

  const write = (next: ListState) => setParams(toSearchParams(next), { replace: true });

  return {
    filters,
    page,
    pageSize,
    update: (patch: Partial<ExpenseFilters>) => write({ filters: { ...filters, ...patch }, page: 1, pageSize }),
    setPage: (next: number) => write({ filters, page: next, pageSize }),
    // Pakeitus dydį – į 1 puslapį
    setPageSize: (size: number) => write({ filters, page: 1, pageSize: size }),
    // Valomi tik filtrai: rikiavimas ir puslapio dydis lieka
    clear: () => write({ filters: { ...emptyFilters, sort: filters.sort }, page: 1, pageSize }),
  };
}
