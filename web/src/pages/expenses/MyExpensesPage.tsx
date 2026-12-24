import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { myExpensesQuery } from '../../api/queries.ts';
import type { ExpenseListRow } from '../../api/types.ts';
import { ActiveFilters } from '../../components/ActiveFilters.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { expenseFilterChips } from '../../features/expenses/expenseFilterChips.ts';
import { countActiveFilters, countByStatus, filterExpenses } from '../../features/expenses/filterExpenses.ts';
import { ExpenseTable } from '../../features/expenses/ExpenseTable.tsx';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { SearchField } from '../../features/expenses/SearchField.tsx';
import { StatusTabs } from '../../features/expenses/StatusTabs.tsx';
import { EXPENSE_PAGE_SIZE, useExpenseListState } from '../../features/expenses/useExpenseListState.ts';
import { pageRange } from '../../lib/pagination.ts';
import { parseId } from '../../lib/params.ts';

// "My expenses". The server gives only the user's own expenses; search, filters and pages work in the browser,
// and the filters live in the address (e.g. /expenses?status=Rejected).

export function MyExpensesPage() {
  const { t } = useTranslation();
  const query = useQuery(myExpensesQuery());
  if (query.isPending) return <><PageHeader title={t('My expenses')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('My expenses')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <MyExpensesView myExpenses={query.data.items} />;
}

function MyExpensesView({ myExpenses }: { myExpenses: readonly ExpenseListRow[] }) {
  const { t } = useTranslation();
  const { projectOptions, ids } = useMemo(() => {
    // The choice of projects has only those in my expenses
    const options = [...new Map(myExpenses.map((e) => [e.projectId, e.projectCode])).entries()]
      .map(([id, code]) => ({ id, code }))
      .sort((a, b) => a.code.localeCompare(b.code));
    return {
      projectOptions: options,
      ids: { employees: new Set<number>(), vendors: new Set<number>(), projects: new Set(options.map((p) => p.id)) },
    };
  }, [myExpenses]);

  const { filters, page, pageSize, update, setPage, setPageSize, clear } = useExpenseListState(ids);

  const filtered = filterExpenses(myExpenses, filters);
  const { current, first, last } = pageRange(page, pageSize, filtered.length);
  const pageItems = filtered.slice(first - 1, last);

  const counts = countByStatus(filterExpenses(myExpenses, { ...filters, status: '' }));
  const total = counts.Submitted + counts.Approved + counts.Rejected + counts.Paid;
  const activeFilters = countActiveFilters(filters);
  const chips = expenseFilterChips(filters, update, { project: (id) => projectOptions.find((p) => p.id === id)?.code ?? '' });
  // "From" is later than "To": say it clearly and not only "nothing found"
  const invalidRange = filters.from !== '' && filters.to !== '' && filters.from > filters.to;

  return (
    <>
      {/* "New expense" is not repeated here, it is already in the menu bar */}
      <PageHeader
        title={t('My expenses')}
        actions={
          <FilterPanel activeCount={activeFilters - (filters.status === '' ? 0 : 1)}>
            {/* preventDefault: Enter does not reload the page */}
            <form className="filters" aria-label={t('Expense filters')} onSubmit={(e) => e.preventDefault()}>
              <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder={t('No., vendor, description')} />
              <label>
                {t('Project')}
                <select className="input" value={filters.projectId ?? ''} onChange={(e) => update({ projectId: parseId(e.target.value) })}>
                  <option value="">{t('All')}</option>
                  {projectOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code}
                    </option>
                  ))}
                </select>
              </label>
              <DateField label={t('From')} value={filters.from} max={filters.to} invalid={invalidRange} onChange={(value) => update({ from: value })} />
              <DateField label={t('To')} value={filters.to} min={filters.from} invalid={invalidRange} onChange={(value) => update({ to: value })} />
            </form>
          </FilterPanel>
        }
      />

      <ActiveFilters chips={chips} onClear={clear} />

      {/* The tabs of a folder: the chosen one is a part of the table under it */}
      <StatusTabs value={filters.status} counts={counts} total={total} onChange={(status) => update({ status })} />

      {/* The text of an empty list depends on the reason: a wrong period, no expenses, or a filter that finds nothing */}
      {invalidRange ? (
        <Empty kind="search">{t('"From" is later than "To". Change the period.')}</Empty>
      ) : myExpenses.length === 0 ? (
        <Empty
          title={t('You have no expenses yet.')}
          action={
            <Link to="/expenses/new" className="button button-main">
              {t('Add the first expense')}
            </Link>
          }
        >
          {t('Add the receipt before it goes through the washing machine.')}
        </Empty>
      ) : filtered.length === 0 ? (
        <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
      ) : (
        <ExpenseTable items={pageItems} sort={filters.sort} onSort={(sort) => update({ sort })} showStatus={filters.status === ''} />
      )}
      <Pagination page={current} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} defaultPageSize={EXPENSE_PAGE_SIZE} />
    </>
  );
}
