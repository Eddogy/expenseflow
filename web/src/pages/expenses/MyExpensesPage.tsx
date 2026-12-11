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

// ============================================================================
// MyExpensesPage.tsx – puslapis „Mano išlaidos“ (P4, naudojimo atvejis UC3: darbuotojas mato savo išlaidas).
// Duomenis atsiunčia serveris (GET /api/v1/expenses): jis atiduoda TIK prisijungusio žmogaus išlaidas, todėl svetimų
// čia pamatyti neįmanoma. Paieška, filtrai (būsena, projektas, laikotarpis) ir puslapiai po 50 daromi naršyklėje.
// Filtrai ir puslapis laikomi ADRESE – žr. useExpenseListState.ts; todėl „Pradžios“ kortelė „Atmesta 1“ gali vesti
// tiesiai į /expenses?status=Atmesta.
// ============================================================================

/** Puslapis gauna eilutes iš serverio; kol kraunasi ar nepavyksta – atitinkama žinutė. */
export function MyExpensesPage() {
  const query = useQuery(myExpensesQuery());
  if (query.isPending) return <><PageHeader title="Mano išlaidos" /><Loading /></>;
  if (query.isError) return <><PageHeader title="Mano išlaidos" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <MyExpensesView myExpenses={query.data.items} />;
}

function MyExpensesView({ myExpenses }: { myExpenses: readonly ExpenseListRow[] }) {
  // useMemo – perskaičiuoja tik pasikeitus sąrašui, o ne kiekvieną kartą perpiešiant (pvz., rašant paieškoje)
  const { projectOptions, ids } = useMemo(() => {
    // Projektų pasirinkimas – tik tie, kurie yra MANO išlaidose; tie patys numeriai tikrinami ir adrese
    const options = [...new Map(myExpenses.map((e) => [e.projectId, e.projectCode])).entries()]
      .map(([id, code]) => ({ id, code }))
      .sort((a, b) => a.code.localeCompare(b.code));
    return {
      projectOptions: options,
      ids: { employees: new Set<number>(), vendors: new Set<number>(), projects: new Set(options.map((p) => p.id)) },
    };
  }, [myExpenses]);

  const { filters, page, pageSize, update, setPage, setPageSize, clear } = useExpenseListState(ids);

  // 1) filtruojame ir rikiuojame visas mano išlaidas, 2) paimame tik šio puslapio dalį
  const filtered = filterExpenses(myExpenses, filters);
  const { current, first, last } = pageRange(page, pageSize, filtered.length);
  const pageItems = filtered.slice(first - 1, last);

  const counts = countByStatus(filterExpenses(myExpenses, { ...filters, status: '' }));
  const total = counts.Pateikta + counts.Patvirtinta + counts.Atmesta + counts.Apmoketa;
  const activeFilters = countActiveFilters(filters);
  const chips = expenseFilterChips(filters, update, { project: (id) => projectOptions.find((p) => p.id === id)?.code ?? '' });
  // „Nuo“ vėlesnė už „Iki“ – tokio laikotarpio nėra; pasakome aiškiai, o ne tik „nerasta“
  const invalidRange = filters.from !== '' && filters.to !== '' && filters.from > filters.to;

  return (
    <>
      {/* Mygtuko „Nauja išlaida“ čia nėra sąmoningai: jis jau yra meniu juostoje (kompiuteryje) ir kaip „+“
          viršutinėje juostoje (telefone), todėl matomas iš bet kurio puslapio. Dubliuoti jo nereikia. */}
      <PageHeader title="Mano išlaidos" />

      <StatusTabs value={filters.status} counts={counts} total={total} onChange={(status) => update({ status })} />

      {/* Telefone filtrai slepiami už mygtuko „Filtrai“ (žr. FilterPanel); būsena – skirtukuose, todėl į skaičių neįtraukiama */}
      <FilterPanel activeCount={activeFilters - (filters.status === '' ? 0 : 1)}>
        {/* onSubmit su preventDefault – kad Enter paspaudimas laukuose neperkrautų puslapio (filtrai veikia iškart) */}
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
          {/* Laikotarpis (P4: filtras pagal datą) – tas pats lietuviškas kalendorius kaip „Visose išlaidose“ */}
          <DateField label="Nuo" value={filters.from} max={filters.to} invalid={invalidRange} onChange={(value) => update({ from: value })} />
          <DateField label="Iki" value={filters.to} min={filters.from} invalid={invalidRange} onChange={(value) => update({ to: value })} />
        </form>
      </FilterPanel>

      {/* Įjungti filtrai – žymėmis virš lentelės (telefone paties filtrų skydelio nematyti, o žymės matomos visada) */}
      <ActiveFilters chips={chips} onClear={clear} />

      {/* Tuščio vaizdo tekstas skiriasi pagal priežastį: blogas laikotarpis, visai neturime išlaidų (kviečiame sukurti)
          arba tik filtras nieko neranda (siūlome pakeisti filtrą). Vienodas tekstas klaidintų. */}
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
      {/* Puslapiai ir „Rodoma 1–50 iš 72“ – tas pats komponentas kaip „Visose išlaidose“ */}
      <Pagination page={current} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} defaultPageSize={EXPENSE_PAGE_SIZE} />
    </>
  );
}
