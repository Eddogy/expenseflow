import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { approvalQueueQuery } from '../../api/queries.ts';
import type { ApprovalQueueItem, ExpenseCategory } from '../../api/types.ts';
import { ActiveFilters, type FilterChip } from '../../components/ActiveFilters.tsx';
import { WarningList } from '../../components/Badges.tsx';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { countQueueFilters, filterQueue, type QueueFilters, type QueueSort } from '../../features/approvals/filterQueue.ts';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { SearchField } from '../../features/expenses/SearchField.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney, plural } from '../../lib/format.ts';
import { categoryLabels } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';
import { showToast } from '../../lib/toast.ts';

// P8: vadovo tvirtinimo eilė (R2, R12). Eilę ir įspėjimus skaičiuoja serveris; filtrai laikomi adrese, kad išliktų grįžus.

const sortLabels: Record<QueueSort, string> = {
  oldest: 'Seniausios pirmos',
  newest: 'Naujausios pirmos',
  amountDesc: 'Didžiausia suma',
  amountAsc: 'Mažiausia suma',
};
const isSort = (v: string | null): v is QueueSort => v !== null && v in sortLabels;
const isCategory = (v: string | null): v is ExpenseCategory => v !== null && v in categoryLabels;

/** Filtrai iš adreso ir jų keitimas. replace: true – kiekviena raidė paieškoje nekuria naujo „Atgal“ žingsnio. */
function useQueueFilters() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const category = params.get('cat');
  const filters: QueueFilters = {
    search: params.get('q') ?? '',
    employeeId: parseId(params.get('emp') ?? ''),
    project: params.get('prj') ?? '',
    category: isCategory(category) ? category : '',
    warningsOnly: params.get('warn') === '1',
    sort: isSort(sort) ? sort : 'oldest',
  };

  const update = (patch: Partial<QueueFilters>) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    // Į adresą rašome tik tai, kas nustatyta – „tuščias“ adresas lieka trumpas
    if (next.search.trim() !== '') p.set('q', next.search);
    if (next.employeeId !== null) p.set('emp', String(next.employeeId));
    if (next.project !== '') p.set('prj', next.project);
    if (next.category !== '') p.set('cat', next.category);
    if (next.warningsOnly) p.set('warn', '1');
    if (next.sort !== 'oldest') p.set('sort', next.sort);
    setParams(p, { replace: true });
  };
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  return { filters, update, clear };
}

export function ApprovalQueuePage() {
  const query = useQuery(approvalQueueQuery());
  const header = <PageHeader title="Tvirtinimo eilė" />;
  if (query.isPending) return <>{header}<Loading /></>;
  if (query.isError) return <>{header}<ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return (
    <>
      {header}
      {query.data.length === 0 ? (
        <Empty>Išlaidų, kurias reikėtų tvirtinti, nėra. Kai pavaldiniai jų pateiks, jos atsiras čia.</Empty>
      ) : (
        <QueueView items={query.data} />
      )}
    </>
  );
}

const expenseForms = ['išlaida', 'išlaidos', 'išlaidų'] as const;

/** Kurią išlaidą ką tik patvirtino ar atmetė ({ leaving } nuorodos būsenoje). */
function readLeaving(state: unknown): number | null {
  return typeof state === 'object' && state !== null && 'leaving' in state && typeof state.leaving === 'number' ? state.leaving : null;
}

/** Kartu tvirtinti galima tik išlaidas su dokumentu (R3) ir be įspėjimų; kitas vadovas turi peržiūrėti atskirai. */
const canBulkApprove = (d: ApprovalQueueItem) => d.receiptCount > 0 && d.warnings.length === 0;

function QueueView({ items }: { items: readonly ApprovalQueueItem[] }) {
  const { filters, update, clear } = useQueueFilters();
  const queryClient = useQueryClient();
  const location = useLocation();

  // Išnykstančių eilučių kopija: sąrašas iš serverio gali atsinaujinti anksčiau, nei baigsis animacija.
  const [leaving, setLeaving] = useState<ApprovalQueueItem[]>(() => {
    const id = readLeaving(location.state);
    return items.filter((i) => i.id === id);
  });
  const [gone, setGone] = useState<ReadonlySet<number>>(() => new Set()); // jau išnykusios – nebepiešiamos
  const leavingIds = new Set(leaving.map((i) => i.id));

  // Eilutė baigė išnykti: paslepiame ją, o kai išnyko visos – atsisiunčiame eilę iš naujo
  const finishLeaving = (id: number) => {
    setGone((prev) => new Set(prev).add(id));
    setLeaving((prev) => {
      const rest = prev.filter((i) => i.id !== id);
      if (rest.length === 0) void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      return rest;
    });
  };

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(() => new Set());

  // Pasirinkimuose – tik tie darbuotojai, projektai ir kategorijos, kurie yra eilėje
  const options = useMemo(() => {
    const employees = new Map<number, string>();
    const projects = new Set<string>();
    const categories = new Set<ExpenseCategory>();
    for (const i of items) {
      employees.set(i.employeeId, i.employeeName);
      projects.add(i.projectCode);
      categories.add(i.category);
    }
    return {
      employees: [...employees].map(([id, name]) => ({ value: String(id), label: name })).sort((a, b) => a.label.localeCompare(b.label, 'lt')),
      projects: [...projects].sort(),
      categories: [...categories].sort((a, b) => categoryLabels[a].localeCompare(categoryLabels[b], 'lt')),
    };
  }, [items]);

  // Rodomos: serverio eilė + dar išnykstančios kopijos, be jau išnykusių
  const visible = [...items.filter((i) => !gone.has(i.id)), ...leaving.filter((g) => !items.some((i) => i.id === g.id) && !gone.has(g.id))];
  const shown = filterQueue(visible, filters);
  const allCount = items.filter((i) => !leavingIds.has(i.id) && !gone.has(i.id)).length;
  const shownCount = shown.filter((d) => !leavingIds.has(d.id)).length;
  const selected = shown.filter((d) => selectedIds.has(d.id) && canBulkApprove(d) && !leavingIds.has(d.id));
  const selectedSum = formatMoney(selected.reduce((sum, d) => sum + Math.round(d.amount * 100), 0) / 100);

  // Kiekvieną tvirtiname atskirai: serveris kiekvienai tikrina taisykles ir versiją (R17), nepavykusios lieka sąraše.
  const approveMany = useMutation({
    mutationFn: async (list: readonly ApprovalQueueItem[]) => {
      const ok: ApprovalQueueItem[] = [];
      const failed: string[] = [];
      for (const d of list) {
        try {
          await ensureOk(api.POST('/api/v1/approvals/{expenseId}/approve', { params: { path: { expenseId: d.id } }, body: { comment: null, rowVersion: d.rowVersion } }));
          ok.push(d);
        } catch (error) {
          failed.push(`#${d.id} – ${errorMessage(error)}`);
        }
      }
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      setSelectedIds(new Set());
      setLeaving((prev) => [...prev, ...ok]); // patvirtintos sklandžiai išnyks
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      const done = ok.length > 0 ? `Patvirtinta: ${plural(ok.length, expenseForms)}.` : '';
      showToast(failed.length > 0 ? `${done} Nepavyko: ${failed.join('; ')}.`.trim() : done, failed.length > 0 ? 'danger' : 'success');
    },
  });

  const employeeName = options.employees.find((o) => o.value === String(filters.employeeId))?.label ?? '';

  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: 'Paieška', value: filters.search, onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null) chips.push({ key: 'emp', label: 'Darbuotojas', value: employeeName, onRemove: () => update({ employeeId: null }) });
  if (filters.project !== '') chips.push({ key: 'prj', label: 'Projektas', value: filters.project, onRemove: () => update({ project: '' }) });
  if (filters.category !== '') chips.push({ key: 'cat', label: 'Kategorija', value: categoryLabels[filters.category], onRemove: () => update({ category: '' }) });
  if (filters.warningsOnly) chips.push({ key: 'warn', label: 'Rodoma', value: 'tik su įspėjimais', onRemove: () => update({ warningsOnly: false }) });

  return (
    <>
      {/* Telefone filtrai paslėpti už mygtuko „Filtrai“ */}
      <FilterPanel activeCount={countQueueFilters(filters)}>
        <form className="filters" aria-label="Tvirtinimo eilės filtrai" onSubmit={(e) => e.preventDefault()}>
          <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder="Nr., darbuotojas, pardavėjas, projektas" />
          <Combobox label="Darbuotojas" value={filters.employeeId === null ? '' : String(filters.employeeId)} options={options.employees} onChange={(value) => update({ employeeId: parseId(value) })} />
          <label>
            Projektas
            <select className="input" value={filters.project} onChange={(e) => update({ project: e.target.value })}>
              <option value="">Visi</option>
              {options.projects.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Kategorija
            <select className="input" value={filters.category} onChange={(e) => update({ category: isCategory(e.target.value) ? e.target.value : '' })}>
              <option value="">Visos</option>
              {options.categories.map((c) => (
                <option key={c} value={c}>{categoryLabels[c]}</option>
              ))}
            </select>
          </label>
          <label>
            Rikiuoti
            <select className="input" value={filters.sort} onChange={(e) => update({ sort: isSort(e.target.value) ? e.target.value : 'oldest' })}>
              {Object.entries(sortLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="checkbox filters-check">
            <input type="checkbox" checked={filters.warningsOnly} onChange={(e) => update({ warningsOnly: e.target.checked })} />
            Tik su įspėjimais
          </label>
        </form>
      </FilterPanel>

      <ActiveFilters chips={chips} onClear={clear} />

      {/* aria-live: skaitytuvas praneša pakeitus filtrą, todėl <p> lieka net tuščias */}
      <p className="queue-count" aria-live="polite">
        {/* Skaičius – tik filtruojant; išnykstančios eilutės neįskaičiuojamos */}
        {shownCount === allCount ? '' : `Rasta ${shownCount} iš ${allCount}`}
      </p>

      {shown.length === 0 ? (
        <Empty>Pagal pasirinktus filtrus išlaidų nerasta. Pakeiskite arba išvalykite filtrus.</Empty>
      ) : (
        <QueueTable
          items={shown}
          leavingIds={leavingIds}
          onLeft={finishLeaving}
          selectedIds={selectedIds}
          onSelect={(ids) => setSelectedIds(ids)}
        />
      )}

      {/* Pažymėtas išlaidas galima patvirtinti vienu paspaudimu */}
      <SelectionBar count={selected.length} summary={`Pažymėta: ${selected.length}, suma ${selectedSum}`} onClear={() => setSelectedIds(new Set())}>
        <ConfirmButton
          label={approveMany.isPending ? 'Tvirtinama…' : 'Patvirtinti'}
          className="btn btn-primary btn-sm"
          confirmClassName="btn btn-primary"
          confirmLabel="Patvirtinti"
          disabled={approveMany.isPending}
          question={`Patvirtinti ${plural(selected.length, ['išlaidą', 'išlaidas', 'išlaidų'])} už ${selectedSum}? ${
            selected.length === 1
              ? 'Ji turi dokumentą ir neturi įspėjimų; po patvirtinimo ją apmokės buhalterija.'
              : 'Jos visos turi dokumentus ir neturi įspėjimų; po patvirtinimo jas apmokės buhalterija.'
          }`}
          onConfirm={() => approveMany.mutate(selected)}
        />
      </SelectionBar>
    </>
  );
}

interface QueueTableProps {
  items: readonly ApprovalQueueItem[];
  leavingIds: ReadonlySet<number>; // eilutės, kurios dabar išnyksta (patvirtintos)
  onLeft: (id: number) => void; // eilutė baigė išnykti
  selectedIds: ReadonlySet<number>;
  onSelect: (ids: ReadonlySet<number>) => void;
}

function QueueTable({ items, leavingIds, onLeft, selectedIds, onSelect }: QueueTableProps) {
  const location = useLocation(); // išlaidos puslapis pagal tai grąžins atgal kartu su filtrais
  const selectable = items.filter((d) => canBulkApprove(d) && !leavingIds.has(d.id));
  const allSelected = selectable.length > 0 && selectable.every((d) => selectedIds.has(d.id));
  const toggle = (id: number, on: boolean) => {
    const next = new Set(selectedIds);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };
  return (
    <div className="table-wrap" role="region" aria-label="Tvirtinimo eilės lentelė">
      <table className="data table-cards">
        <thead>
          <tr>
            {/* Pažymi visas rodomas išlaidas, kurias galima tvirtinti kartu */}
            <th scope="col" className="check-col">
              <input type="checkbox" aria-label="Pažymėti visas išlaidas be įspėjimų" checked={allSelected} disabled={selectable.length === 0} onChange={(e) => onSelect(e.target.checked ? new Set(selectable.map((d) => d.id)) : new Set())} />
            </th>
            <th scope="col">Nr.</th>
            <th scope="col">Data</th>
            <th scope="col">Darbuotojas</th>
            <th scope="col">Pardavėjas</th>
            {/* Projektas ir kategorija – viename stulpelyje, kad lentelė būtų siauresnė */}
            <th scope="col" className="hide-sm">Projektas</th>
            <th scope="col" className="num">
              Suma
            </th>
            <th scope="col">Įspėjimai</th>
            <th scope="col">
              <span className="visually-hidden">Veiksmas</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((d) => (
            <ClickableRow
              key={d.id}
              to={`/approvals/${d.id}`}
              className={leavingIds.has(d.id) ? 'is-leaving' : undefined}
              onAnimationEnd={leavingIds.has(d.id) ? () => onLeft(d.id) : undefined}
            >
              {/* Varnelės paspaudimas eilutės neatidaro */}
              <td className="check-col" data-label="Tvirtinti kartu">
                {canBulkApprove(d) && !leavingIds.has(d.id) && (
                  <input type="checkbox" aria-label={`Pažymėti išlaidą #${d.id} tvirtinti kartu`} checked={selectedIds.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
                )}
              </td>
              {/* Numeris veda į išlaidos peržiūrą – pasižiūrėti prieš sprendžiant */}
              <td data-label="Nr.">
                <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${d.id}`}>
                  #{d.id}
                </Link>
              </td>
              <td className="nowrap" data-label="Data">{formatDate(d.expenseDate)}</td>
              <td data-label="Darbuotojas">{d.employeeName}</td>
              <td data-label="Pardavėjas">{d.vendorName}</td>
              <td className="hide-sm">
                <span className="nowrap">{d.projectCode}</span>
                <span className="cell-sub">{categoryLabels[d.category]}</span>
              </td>
              <td className="num" data-label="Suma">{formatMoney(d.amount)}</td>
              {/* Trūkstamas dokumentas rodomas kaip įspėjimas, o ne atskiras stulpelis */}
              <td data-label="Įspėjimai">
                <WarningList warnings={d.receiptCount > 0 ? d.warnings : [{ code: 'NoReceipt', message: 'Nėra dokumento – patvirtinti negalima' }, ...d.warnings]} />
              </td>
              <td className="row-action-cell">
                {/* Spaudžiama visa eilutė, todėl kompiuteryje užrašas matomas tik užvedus pelę ar fokusavus; telefone – visada */}
                <Link to={`/approvals/${d.id}`} className="row-action">
                  Spręsti <span aria-hidden="true">→</span>
                </Link>
              </td>
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
