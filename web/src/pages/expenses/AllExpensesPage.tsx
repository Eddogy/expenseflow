import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { allExpensesQuery } from '../../api/queries.ts';
import { ActiveFilters } from '../../components/ActiveFilters.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { AllExpensesTable } from '../../features/expenses/AllExpensesTable.tsx';
import { expenseFilterChips } from '../../features/expenses/expenseFilterChips.ts';
import { countActiveFilters, countByStatus, filterExpenses } from '../../features/expenses/filterExpenses.ts';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { SearchField } from '../../features/expenses/SearchField.tsx';
import { StatusTabs } from '../../features/expenses/StatusTabs.tsx';
import { EXPENSE_PAGE_SIZE, useExpenseListState } from '../../features/expenses/useExpenseListState.ts';
import { parseId } from '../../lib/params.ts';
import { pageRange } from '../../lib/pagination.ts';
import type { AllExpenseRow } from '../../api/types.ts';

// "All expenses": expenses + employees + vendors + projects, joined on the server.
// Search, filters, sorting and pages of 50 work in the browser, and the filters live in the address.

// The choices of the filters come from the rows themselves
type Option = { value: string; label: string };
const optionLabel = (options: readonly Option[], id: number) => options.find((o) => o.value === String(id))?.label ?? '';

function buildOptions(rows: readonly AllExpenseRow[]) {
  const employees = new Map<number, string>();
  const vendors = new Map<number, string>();
  const projects = new Map<number, string>();
  for (const r of rows) {
    employees.set(r.employeeId, r.employeeName);
    if (r.vendorId !== null) vendors.set(r.vendorId, r.vendorName);
    projects.set(r.projectId, r.projectCode);
  }
  const toOptions = (map: Map<number, string>): Option[] =>
    [...map].map(([id, label]) => ({ value: String(id), label })).sort((x, y) => x.label.localeCompare(y.label, 'lt'));
  return {
    employeeOptions: toOptions(employees),
    vendorOptions: toOptions(vendors),
    projectOptions: toOptions(projects),
    // An invalid ?vendor=999 is silently ignored
    ids: { employees: new Set(employees.keys()), vendors: new Set(vendors.keys()), projects: new Set(projects.keys()) },
  };
}

export function AllExpensesPage() {
  const { t } = useTranslation();
  const query = useQuery(allExpensesQuery());
  if (query.isPending) return <><PageHeader title={t('All expenses')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('All expenses')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <AllExpensesView rows={query.data.items} />;
}

function AllExpensesView({ rows }: { rows: readonly AllExpenseRow[] }) {
  const { t } = useTranslation();
  const { employeeOptions, vendorOptions, projectOptions, ids } = useMemo(() => buildOptions(rows), [rows]);
  const { filters, page, pageSize, update, setPage, setPageSize, clear } = useExpenseListState(ids);

  const filtered = filterExpenses(rows, filters);
  const { current, first, last } = pageRange(page, pageSize, filtered.length);
  const pageItems = filtered.slice(first - 1, last); // slice(from, to): "to" is not included; first counts from 1

  // The numbers of the tabs use all filters except the status
  const counts = countByStatus(filterExpenses(rows, { ...filters, status: '' }));
  const total = counts.Submitted + counts.Approved + counts.Rejected + counts.Paid;

  const activeFilters = countActiveFilters(filters);
  const chips = expenseFilterChips(filters, update, {
    employee: (id) => optionLabel(employeeOptions, id),
    vendor: (id) => optionLabel(vendorOptions, id),
    project: (id) => optionLabel(projectOptions, id),
  });
  // "From" is later than "To": say it clearly
  const invalidRange = filters.from !== '' && filters.to !== '' && filters.from > filters.to;

  return (
    <>
      <PageHeader
        title={t('All expenses')}
        actions={
          <FilterPanel activeCount={activeFilters - (filters.status === '' ? 0 : 1)}>
            <form className="filters" aria-label={t('Expense filters')} onSubmit={(e) => e.preventDefault()}>
              <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder={t('No., vendor, employee, project')} />
              <Combobox label={t('Employee')} value={filters.employeeId === null ? '' : String(filters.employeeId)} options={employeeOptions} onChange={(value) => update({ employeeId: parseId(value) })} />
              <Combobox label={t('Vendor')} value={filters.vendorId === null ? '' : String(filters.vendorId)} options={vendorOptions} onChange={(value) => update({ vendorId: parseId(value) })} />
              <Combobox label={t('Project')} value={filters.projectId === null ? '' : String(filters.projectId)} options={projectOptions} onChange={(value) => update({ projectId: parseId(value) })} />
              {/* min / max are the days not available in the calendar; a range typed by hand is checked separately */}
              <DateField label={t('From')} value={filters.from} max={filters.to} invalid={invalidRange} onChange={(value) => update({ from: value })} />
              <DateField label={t('To')} value={filters.to} min={filters.from} invalid={invalidRange} onChange={(value) => update({ to: value })} />
            </form>
          </FilterPanel>
        }
      />

      <ActiveFilters chips={chips} onClear={clear} />

      {/* The tabs of a folder: the chosen one is a part of the table under it */}
      <StatusTabs value={filters.status} counts={counts} total={total} onChange={(status) => update({ status })} />

      {invalidRange ? (
        <Empty kind="search">{t('"From" is later than "To". Change the period.')}</Empty>
      ) : filtered.length === 0 ? (
        <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
      ) : (
        <AllExpensesTable items={pageItems} sort={filters.sort} onSort={(sort) => update({ sort })} showStatus={filters.status === ''} />
      )}
      <Pagination page={current} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} defaultPageSize={EXPENSE_PAGE_SIZE} />
    </>
  );
}
