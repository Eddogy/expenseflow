import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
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

// ============================================================================
// AllExpensesPage.tsx – „Visos išlaidos“ (P11, B1 ir A1). Tai JOIN PUSLAPIS (duomenys iš ≥ 3 lentelių
// vienoje lentelėje): išlaidos + darbuotojai + pardavėjai + projektai, su paieška, filtrais, rikiavimu ir puslapiavimu po 50.
// Filtrai ir puslapis laikomi ADRESE (žr. useExpenseListState.ts), todėl išlieka perkrovus ir grįžus iš išlaidos puslapio.
// Duomenis sujungia serveris SQL užklausa su trimis INNER JOIN (GET /api/v1/expenses/all); filtravimas čia kol kas daromas naršyklėje.
// ============================================================================

// Filtrų pasirinkimai sudaromi iš pačių gautų eilučių (kokie darbuotojai, pardavėjai ir projektai šiuose duomenyse yra).
// Ieškomų sąrašų (Combobox) variantai: reikšmė – numeris tekstu, užrašas – ką mato žmogus.
type Option = { value: string; label: string };
const optionLabel = (options: readonly Option[], id: number) => options.find((o) => o.value === String(id))?.label ?? '';

function buildOptions(rows: readonly AllExpenseRow[]) {
  const employees = new Map<number, string>();
  const vendors = new Map<number, string>();
  const projects = new Map<number, string>();
  for (const r of rows) {
    employees.set(r.employeeId, r.employeeName);
    vendors.set(r.vendorId, r.vendorName);
    projects.set(r.projectId, r.projectCode);
  }
  const toOptions = (map: Map<number, string>): Option[] =>
    [...map].map(([id, label]) => ({ value: String(id), label })).sort((x, y) => x.label.localeCompare(y.label, 'lt'));
  return {
    employeeOptions: toOptions(employees),
    vendorOptions: toOptions(vendors),
    projectOptions: toOptions(projects),
    // Egzistuojančių numerių rinkiniai adreso tikrinimui (netinkamas ?vendor=999 tyliai ignoruojamas)
    ids: { employees: new Set(employees.keys()), vendors: new Set(vendors.keys()), projects: new Set(projects.keys()) },
  };
}

/** Puslapis gauna eilutes iš serverio (API JOIN per keturias lenteles); kol kraunasi ar nepavyksta – atitinkama žinutė. */
export function AllExpensesPage() {
  const query = useQuery(allExpensesQuery());
  if (query.isPending) return <><PageHeader title="Visos išlaidos" /><Loading /></>;
  if (query.isError) return <><PageHeader title="Visos išlaidos" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <AllExpensesView rows={query.data.items} />;
}

function AllExpensesView({ rows }: { rows: readonly AllExpenseRow[] }) {
  const { employeeOptions, vendorOptions, projectOptions, ids } = useMemo(() => buildOptions(rows), [rows]);
  const { filters, page, pageSize, update, setPage, setPageSize, clear } = useExpenseListState(ids);

  // 1) filtruojame ir rikiuojame VISĄ sąrašą, 2) iš jo paimame tik šio puslapio dalį (slice)
  const filtered = filterExpenses(rows, filters);
  const { current, first, last } = pageRange(page, pageSize, filtered.length);
  const pageItems = filtered.slice(first - 1, last); // slice(nuo, iki) – „iki“ nepriklauso; first skaičiuojamas nuo 1

  // Skaičiai skirtukams: pritaikyti VISI filtrai, KAIP BŪSENOS (kad skirtukas rodytų, kiek išlaidų gautum jį paspaudęs)
  const counts = countByStatus(filterExpenses(rows, { ...filters, status: '' }));
  const total = counts.Pateikta + counts.Patvirtinta + counts.Atmesta + counts.Apmoketa;

  const activeFilters = countActiveFilters(filters);
  const chips = expenseFilterChips(filters, update, {
    employee: (id) => optionLabel(employeeOptions, id),
    vendor: (id) => optionLabel(vendorOptions, id),
    project: (id) => optionLabel(projectOptions, id),
  });
  // „Nuo“ vėlesnė už „Iki“ – intervalas neįmanomas; sakome tai aiškiai, o ne tik „nerasta“
  const invalidRange = filters.from !== '' && filters.to !== '' && filters.from > filters.to;

  return (
    <>
      <PageHeader title="Visos išlaidos" />

      <StatusTabs value={filters.status} counts={counts} total={total} onChange={(status) => update({ status })} />

      {/* Telefone filtrai slepiami už mygtuko „Filtrai“; skaičius rodo tik tuos, kurių nematyti skirtukuose (būsena – skirtukuose) */}
      <FilterPanel activeCount={activeFilters - (filters.status === '' ? 0 : 1)}>
        <form className="filters" aria-label="Išlaidų filtrai" onSubmit={(e) => e.preventDefault()}>
          <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder="Nr., pardavėjas, darbuotojas, projektas" />
          {/* Combobox – sąrašas su paieška: rašai „circ“ ir lieka tik tinkami variantai (žr. komponentą) */}
          <Combobox label="Darbuotojas" value={filters.employeeId === null ? '' : String(filters.employeeId)} options={employeeOptions} onChange={(value) => update({ employeeId: parseId(value) })} />
          <Combobox label="Pardavėjas" value={filters.vendorId === null ? '' : String(filters.vendorId)} options={vendorOptions} onChange={(value) => update({ vendorId: parseId(value) })} />
          <Combobox label="Projektas" value={filters.projectId === null ? '' : String(filters.projectId)} options={projectOptions} onChange={(value) => update({ projectId: parseId(value) })} />
          {/* DateField – lietuviškas kalendorius (žr. komponentą). max / min – kalendoriuje „Nuo“ vėlesnės už „Iki“ dienos
              pažymimos kaip negalimos (rankiniu būdu įrašyti vis tiek galima, todėl žemiau dar patikriname).
              invalid – skaitytuvas sužino, kad laukas netinkamas. */}
          <DateField label="Nuo" value={filters.from} max={filters.to} invalid={invalidRange} onChange={(value) => update({ from: value })} />
          <DateField label="Iki" value={filters.to} min={filters.from} invalid={invalidRange} onChange={(value) => update({ to: value })} />
        </form>
      </FilterPanel>

      {/* Rikiuojama paspaudus lentelės antraštę (Data, Darbuotojas, Suma); įjungti filtrai – žymėmis, kad matytųsi ir telefone,
          kur filtrų skydelis sulankstytas. Mygtuko „Išvalyti filtrus“ nebereikia: žymė nuima vieną, „Išvalyti viską“ – visas. */}
      <ActiveFilters chips={chips} onClear={clear} />

      {invalidRange ? (
        <Empty>Data „Nuo“ yra vėlesnė už datą „Iki“. Pakeiskite laikotarpį.</Empty>
      ) : filtered.length === 0 ? (
        <Empty>Pagal pasirinktus filtrus išlaidų nerasta. Pakeiskite arba išvalykite filtrus.</Empty>
      ) : (
        <AllExpensesTable items={pageItems} sort={filters.sort} onSort={(sort) => update({ sort })} showStatus={filters.status === ''} />
      )}
      <Pagination page={current} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={setPageSize} defaultPageSize={EXPENSE_PAGE_SIZE} />
    </>
  );
}
