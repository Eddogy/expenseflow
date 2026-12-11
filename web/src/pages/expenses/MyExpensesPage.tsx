import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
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

// P4: „Mano išlaidos“. Serveris atiduoda tik savo išlaidas; paieška, filtrai ir puslapiai – naršyklėje,
// filtrai laikomi adrese (pvz., /expenses?status=Atmesta).

export function MyExpensesPage() {
  const query = useQuery(myExpensesQuery());
  if (query.isPending) return <><PageHeader title="Mano išlaidos" /><Loading /></>;
  if (query.isError) return <><PageHeader title="Mano išlaidos" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <MyExpensesView myExpenses={query.data.items} />;
}

function MyExpensesView({ myExpenses }: { myExpenses: readonly ExpenseListRow[] }) {
  const { projectOptions, ids } = useMemo(() => {
    // Projektų pasirinkimas – tik tie, kurie yra mano išlaidose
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
  const total = counts.Pateikta + counts.Patvirtinta + counts.Atmesta + counts.Apmoketa;
  const activeFilters = countActiveFilters(filters);
  const chips = expenseFilterChips(filters, update, { project: (id) => projectOptions.find((p) => p.id === id)?.code ?? '' });
  // „Nuo“ vėlesnė už „Iki“ – pasakome aiškiai, ne tik „nerasta“
  const invalidRange = filters.from !== '' && filters.to !== '' && filters.from > filters.to;

  return (
    <>
      {/* „Nauja išlaida“ čia nedubliuojama – ji jau meniu juostoje */}
      <PageHeader title="Mano išlaidos" />

      <StatusTabs value={filters.status} counts={counts} total={total} onChange={(status) => update({ status })} />

      <FilterPanel activeCount={activeFilters - (filters.status === '' ? 0 : 1)}>
        {/* preventDefault – Enter neperkrauna puslapio */}
        <form className="filters" aria-label="Išlaidų filtrai" onSubmit={(e) => e.preventDefault()}>
          <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder="Nr., pardavėjas, aprašymas" />
          <label>
            Projektas
            <select className="input" value={filters.projectId ?? ''} onChange={(e) => update({ projectId: parseId(e.target.value) })}>
              <option value="">Visi</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code}
                </option>
              ))}
            </select>
          </label>
          <DateField label="Nuo" value={filters.from} max={filters.to} invalid={invalidRange} onChange={(value) => update({ from: value })} />
          <DateField label="Iki" value={filters.to} min={filters.from} invalid={invalidRange} onChange={(value) => update({ to: value })} />
        </form>
      </FilterPanel>

      <ActiveFilters chips={chips} onClear={clear} />

      {/* Tuščio sąrašo tekstas pagal priežastį: blogas laikotarpis, nėra išlaidų ar filtras nieko neranda */}
      {invalidRange ? (
        <Empty>Data „Nuo“ yra vėlesnė už datą „Iki“. Pakeiskite laikotarpį.</Empty>
      ) : (
        <ExpenseTable
          items={pageItems}
          sort={filters.sort}
          onSort={(sort) => update({ sort })}
          showStatus={filters.status === ''}
          empty={
            myExpenses.length === 0
              ? 'Dar neturite pateiktų išlaidų. Norėdami pridėti pirmąją, spauskite „Nauja išlaida“.'
              : 'Pagal pasirinktus filtrus išlaidų nerasta. Pakeiskite arba išvalykite filtrus.'
          }
        />
      )}
      <Pagination page={current} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} defaultPageSize={EXPENSE_PAGE_SIZE} />
    </>
  );
}
