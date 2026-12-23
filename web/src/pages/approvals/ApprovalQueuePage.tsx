import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { TextKey } from '../../i18n/index.ts';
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
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabel, isCategory } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';
import { showToast } from '../../lib/toast.ts';

// The manager's approval queue. The server makes the queue and the warnings; the filters live in the address, so that they survive "Back".

const sortLabels: Record<QueueSort, TextKey> = {
  oldest: 'Oldest first',
  newest: 'Newest first',
  amountDesc: 'Highest amount',
  amountAsc: 'Lowest amount',
};
const isSort = (v: string | null): v is QueueSort => v !== null && v in sortLabels;

/** Filters from the address and changing them. replace: true – letters typed into the search do not add "Back" steps. */
function useQueueFilters() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const category = params.get('cat');
  const filters: QueueFilters = {
    search: params.get('q') ?? '',
    employeeId: parseId(params.get('emp') ?? ''),
    project: params.get('prj') ?? '',
    category: category !== null && isCategory(category) ? category : '',
    warningsOnly: params.get('warn') === '1',
    sort: isSort(sort) ? sort : 'oldest',
  };

  const update = (patch: Partial<QueueFilters>) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    // Only what is set goes to the address, so an address without filters stays short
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
  const { t } = useTranslation();
  const query = useQuery(approvalQueueQuery());
  const header = <PageHeader title={t('Approval queue')} />;
  if (query.isPending) return <>{header}<Loading /></>;
  if (query.isError) return <>{header}<ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return (
    <>
      {header}
      {query.data.length === 0 ? (
        <Empty kind="done">{t('Nothing to approve. New expenses from your team will appear here.')}</Empty>
      ) : (
        <QueueView items={query.data} />
      )}
    </>
  );
}


/** Which expense has just been approved or rejected ({ leaving } in the state of the link). */
function readLeaving(state: unknown): number | null {
  return typeof state === 'object' && state !== null && 'leaving' in state && typeof state.leaving === 'number' ? state.leaving : null;
}

/** Only expenses with a document and without warnings can be approved together; the manager must look at the others one by one. */
const canBulkApprove = (d: ApprovalQueueItem) => d.receiptCount > 0 && d.warnings.length === 0;

function QueueView({ items }: { items: readonly ApprovalQueueItem[] }) {
  const { t } = useTranslation();
  const { filters, update, clear } = useQueueFilters();
  const queryClient = useQueryClient();
  const location = useLocation();

  // A copy of the rows that are fading: the list from the server may refresh before the animation ends.
  const [leaving, setLeaving] = useState<ApprovalQueueItem[]>(() => {
    const id = readLeaving(location.state);
    return items.filter((i) => i.id === id);
  });
  const [gone, setGone] = useState<ReadonlySet<number>>(() => new Set()); // already gone, not drawn any more
  const leavingIds = new Set(leaving.map((i) => i.id));

  // A row has faded out: hide it, and when all have gone, load the queue again
  const finishLeaving = (id: number) => {
    setGone((prev) => new Set(prev).add(id));
    setLeaving((prev) => {
      const rest = prev.filter((i) => i.id !== id);
      if (rest.length === 0) void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      return rest;
    });
  };

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(() => new Set());

  // The choices have only the employees, projects and categories that are in the queue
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
      categories: [...categories].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), 'lt')),
    };
  }, [items]);

  // Shown: the queue from the server + the fading copies, without the ones already gone
  const visible = [...items.filter((i) => !gone.has(i.id)), ...leaving.filter((g) => !items.some((i) => i.id === g.id) && !gone.has(g.id))];
  const shown = filterQueue(visible, filters);
  const allCount = items.filter((i) => !leavingIds.has(i.id) && !gone.has(i.id)).length;
  const shownCount = shown.filter((d) => !leavingIds.has(d.id)).length;
  const selected = shown.filter((d) => selectedIds.has(d.id) && canBulkApprove(d) && !leavingIds.has(d.id));
  const selectedSum = formatMoney(selected.reduce((sum, d) => sum + Math.round(d.amount * 100), 0) / 100);

  // Each one is approved separately: the server checks the rules and the version of each, and the failed ones stay in the list.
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
      setLeaving((prev) => [...prev, ...ok]); // the approved ones will fade out
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      const done = ok.length > 0 ? t('Approved: {{count}} expenses.', { count: ok.length }) : '';
      showToast(failed.length > 0 ? `${done} ${t('Not approved: {{list}}', { list: failed.join(' ') })}`.trim() : done, failed.length > 0 ? 'danger' : 'success');
    },
  });

  const employeeName = options.employees.find((o) => o.value === String(filters.employeeId))?.label ?? '';

  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: t('Search'), value: filters.search, onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null) chips.push({ key: 'emp', label: t('Employee'), value: employeeName, onRemove: () => update({ employeeId: null }) });
  if (filters.project !== '') chips.push({ key: 'prj', label: t('Project'), value: filters.project, onRemove: () => update({ project: '' }) });
  if (filters.category !== '') chips.push({ key: 'cat', label: t('Category'), value: categoryLabel(filters.category), onRemove: () => update({ category: '' }) });
  if (filters.warningsOnly) chips.push({ key: 'warn', label: t('Showing'), value: t('only with warnings'), onRemove: () => update({ warningsOnly: false }) });

  return (
    <>
      {/* On a phone the filters are behind the "Filters" button */}
      <FilterPanel activeCount={countQueueFilters(filters)}>
        <form className="filters" aria-label={t('Approval queue filters')} onSubmit={(e) => e.preventDefault()}>
          <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder={t('No., employee, vendor, project')} />
          <Combobox label={t('Employee')} value={filters.employeeId === null ? '' : String(filters.employeeId)} options={options.employees} onChange={(value) => update({ employeeId: parseId(value) })} />
          <label>
            {t('Project')}
            <select className="input" value={filters.project} onChange={(e) => update({ project: e.target.value })}>
              <option value="">{t('All')}</option>
              {options.projects.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Category')}
            <select className="input" value={filters.category} onChange={(e) => update({ category: isCategory(e.target.value) ? e.target.value : '' })}>
              <option value="">{t('Any')}</option>
              {options.categories.map((c) => (
                <option key={c} value={c}>{categoryLabel(c)}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Sort by')}
            <select className="input" value={filters.sort} onChange={(e) => update({ sort: isSort(e.target.value) ? e.target.value : 'oldest' })}>
              {Object.entries(sortLabels).map(([value, label]) => (
                <option key={value} value={value}>{t(label)}</option>
              ))}
            </select>
          </label>
          <label className="checkbox filters-check">
            <input type="checkbox" checked={filters.warningsOnly} onChange={(e) => update({ warningsOnly: e.target.checked })} />
            {t('Only with warnings')}
          </label>
        </form>
      </FilterPanel>

      <ActiveFilters chips={chips} onClear={clear} />

      {/* aria-live: a screen reader announces a changed filter, so <p> stays even when it is empty */}
      <p className="queue-count" aria-live="polite">
        {/* The number is shown only when filtering; fading rows do not count */}
        {shownCount === allCount ? '' : t('{{shownCount}} of {{allCount}} found', { shownCount, allCount })}
      </p>

      {shown.length === 0 ? (
        <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
      ) : (
        <QueueTable
          items={shown}
          leavingIds={leavingIds}
          onLeft={finishLeaving}
          selectedIds={selectedIds}
          onSelect={(ids) => setSelectedIds(ids)}
        />
      )}

      {/* The selected expenses can be approved with one click */}
      <SelectionBar count={selected.length} summary={t('{{count}} selected, {{selectedSum}} in total', { count: selected.length, selectedSum })} onClear={() => setSelectedIds(new Set())}>
        <ConfirmButton
          label={approveMany.isPending ? t('Approving…') : t('Approve')}
          className="button button-main button-small"
          confirmClassName="button button-main"
          confirmLabel={t('Approve')}
          disabled={approveMany.isPending}
          question={t('Approve {{count}} expenses, {{total}} in total? All have a document and no warnings. Accounting pays them next.', { count: selected.length, total: selectedSum })}
          onConfirm={() => approveMany.mutate(selected)}
        />
      </SelectionBar>
    </>
  );
}

interface QueueTableProps {
  items: readonly ApprovalQueueItem[];
  leavingIds: ReadonlySet<number>; // rows that are fading now (approved)
  onLeft: (id: number) => void; // a row has faded out
  selectedIds: ReadonlySet<number>;
  onSelect: (ids: ReadonlySet<number>) => void;
}

function QueueTable({ items, leavingIds, onLeft, selectedIds, onSelect }: QueueTableProps) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will use it to go back together with the filters
  const selectable = items.filter((d) => canBulkApprove(d) && !leavingIds.has(d.id));
  const allSelected = selectable.length > 0 && selectable.every((d) => selectedIds.has(d.id));
  const toggle = (id: number, on: boolean) => {
    const next = new Set(selectedIds);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };
  return (
    <div className="table-wrap" role="region" aria-label={t('Approval queue table')}>
      <table className="data table-cards">
        <thead>
          <tr>
            {/* Selects all the shown expenses that can be approved together */}
            <th scope="col" className="check-col">
              <input type="checkbox" aria-label={t('Select all expenses without warnings')} checked={allSelected} disabled={selectable.length === 0} onChange={(e) => onSelect(e.target.checked ? new Set(selectable.map((d) => d.id)) : new Set())} />
            </th>
            <th scope="col">{t('No.')}</th>
            <th scope="col">{t('Date')}</th>
            <th scope="col">{t('Employee')}</th>
            <th scope="col">{t('Vendor')}</th>
            {/* Project and category share one column, so that the table is narrower */}
            <th scope="col">{t('Project')}</th>
            <th scope="col" className="num">
              {t('Amount')}
            </th>
            <th scope="col">{t('Warnings')}</th>
            <th scope="col">
              <span className="visually-hidden">{t('Action')}</span>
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
              {/* A click on the checkbox does not open the row */}
              <td className="check-col card-tick">
                {canBulkApprove(d) && !leavingIds.has(d.id) && (
                  <input type="checkbox" aria-label={t('Select expense #{{id}} to approve together', { id: d.id })} checked={selectedIds.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
                )}
              </td>
              {/* The number leads to the expense, to look at it before deciding */}
              <td>
                <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: d.id })}>
                  #{d.id}
                </Link>
              </td>
              <td className="nowrap card-side">{formatDate(d.expenseDate)}</td>
              <td className="card-main nowrap">
                {d.employeeName}
                <span className="card-sub">{d.vendorName} · {categoryLabel(d.category)}</span>
              </td>
              <td>{d.vendorName}</td>
              <td>
                <span className="nowrap">{d.projectCode}</span>
                <span className="cell-sub">{categoryLabel(d.category)}</span>
              </td>
              <td className="num card-value">{formatMoney(d.amount)}</td>
              {/* A missing document is shown as a warning, not as a separate column */}
              <td className="card-note">
                <WarningList warnings={d.receiptCount > 0 ? d.warnings : [{ code: 'NoReceipt', message: t('No document – cannot be approved') }, ...d.warnings]} />
              </td>
              <td className="row-action-cell">
                {/* Appears when the mouse is over the row; on a phone the whole card opens the decision */}
                <Link to={`/approvals/${d.id}`} className="row-action">
                  {t('Decide')} <span aria-hidden="true">→</span>
                </Link>
              </td>
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
