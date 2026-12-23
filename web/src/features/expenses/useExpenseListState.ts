import { useSearchParams } from 'react-router';
import { parseIso } from '../../lib/dates.ts';
import { isStatus } from '../../lib/labels.ts';
import { readPageSize } from '../../lib/pagination.ts';
import { emptyFilters, isSort, type ExpenseFilters } from './filterExpenses.ts';

// The filters and the page of a list live in the address: they survive a reload, "Back" works and the link can be shared.
// Every value is checked (allowed lists, regex, real dates); an invalid one is ignored.

/** Which numbers exist in this list (so that an employee or project that does not exist is ignored). */
export interface ListIds {
  employees: ReadonlySet<number>;
  vendors: ReadonlySet<number>;
  projects: ReadonlySet<number>;
}

/** How many expenses are on a page by default (a person can choose another size: ?size=25). */
export const EXPENSE_PAGE_SIZE = 50;

export interface ListState {
  filters: ExpenseFilters;
  page: number;
  pageSize: number;
}

const positiveInteger = /^[1-9][0-9]{0,8}$/; // no plus, leading zero or exponent ("1e2", "007"), as in lib/params.ts

function readId(value: string | null, valid: ReadonlySet<number>): number | null {
  if (value === null || !positiveInteger.test(value)) return null;
  const id = Number(value);
  return valid.has(id) ? id : null;
}

// Only a real date ("2026-02-30" is not)
function readDate(value: string | null): string {
  return value !== null && parseIso(value) !== null ? value : '';
}

/** Address parameters → filters and page (a pure function). */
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

/** Filters and page → address parameters. Default values are not written, so an unfiltered list has a clean address. */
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
 * The state of the list from the address: update() changes the filters and returns to page 1, setPage(), clear().
 * replace: true – changing filters does not add new "Back" steps.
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
    // A new size returns to page 1
    setPageSize: (size: number) => write({ filters, page: 1, pageSize: size }),
    // Only the filters are cleared: the sorting and the page size stay
    clear: () => write({ filters: { ...emptyFilters, sort: filters.sort }, page: 1, pageSize }),
  };
}
