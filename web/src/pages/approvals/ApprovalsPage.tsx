import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { approvalQueueQuery, expenseQuery } from '../../api/queries.ts';
import type { ApprovalQueueItem } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { Decision, type DecisionKind } from '../../features/approvals/Decision.tsx';
import { canBulkApprove } from '../../features/approvals/canBulkApprove.ts';
import { QueueList } from '../../features/approvals/QueueList.tsx';
import { filterQueue, nextInQueue, totalAmount } from '../../features/queue/filterQueue.ts';
import { QueueToolbar } from '../../features/queue/QueueToolbar.tsx';
import { useQueueFilters } from '../../features/queue/useQueueFilters.ts';
import { formatMoney } from '../../lib/format.ts';
import { useIdParam } from '../../lib/params.ts';
import { showToast } from '../../lib/toast.ts';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// The manager's desk: the pile on the left, the document in the middle, the data and two buttons on the right.
// After a decision the next expense opens by itself, so a pile of ten takes ten clicks.
// On a narrow screen the pile and one expense are two separate views, /approvals and /approvals/12.

const LEAVE_MS = 550; // as long as the animation of .is-leaving in queues.css

export function ApprovalsPage() {
  const { t } = useTranslation();
  const query = useQuery(approvalQueueQuery());
  const id = useIdParam();
  const wrongAddress = useParams().id !== undefined && id === null;
  if (wrongAddress) return <NotFoundPage />;

  const header = <PageHeader title={t('Approvals')} />;
  if (query.isPending) return <>{header}<Loading /></>;
  if (query.isError) return <>{header}<ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  if (query.data.length === 0 && id === null) return <>{header}<Empty kind="done">{t('Nothing to approve. New expenses from your team will appear here.')}</Empty></>;
  return <Workdesk items={query.data} openedId={id} />;
}

function Workdesk({ items, openedId }: { items: readonly ApprovalQueueItem[]; openedId: number | null }) {
  const { t } = useTranslation();
  const wide = useMediaQuery('(min-width: 1081px)'); // the same width as in queues.css
  const { filters, update } = useQueueFilters();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const desk = useRef<HTMLDivElement>(null);

  // Decided a moment ago: they fade out of the list, and then the queue is loaded again
  const [leavingIds, setLeavingIds] = useState<ReadonlySet<number>>(() => new Set());
  // What was here when the page opened; whatever comes later slides in, so that it is noticed
  const [knownIds] = useState<ReadonlySet<number>>(() => new Set(items.map((i) => i.id)));
  // A tick belongs to what the manager has seen: if the author changes the expense, its tick is gone
  const [ticks, setTicks] = useState<ReadonlyMap<number, string>>(() => new Map());
  const selectedIds = new Set(items.filter((i) => ticks.get(i.id) === i.rowVersion).map((i) => i.id));
  const setSelectedIds = (ids: ReadonlySet<number>) => setTicks(new Map(items.filter((i) => ids.has(i.id)).map((i) => [i.id, i.rowVersion])));

  function leave(ids: readonly number[]) {
    setLeavingIds((prev) => new Set([...prev, ...ids]));
    void queryClient.invalidateQueries({ queryKey: ['expenses'] });
    setTimeout(async () => {
      await queryClient.invalidateQueries({ queryKey: ['approvals'] });
      setLeavingIds((prev) => new Set([...prev].filter((id) => !ids.includes(id)))); // a corrected expense may come back with the same number
    }, LEAVE_MS);
  }

  const shown = filterQueue(items, filters);
  const waiting = shown.filter((i) => !leavingIds.has(i.id));
  // A wide screen always has something on the desk: without a number in the address, the first of the pile.
  // It stays there when another expense arrives above it, because the manager may be reading it
  const [firstId, setFirstId] = useState<number | null>(null);
  const onDesk = waiting.some((i) => i.id === firstId) ? firstId : (waiting[0]?.id ?? null);
  if (onDesk !== firstId) setFirstId(onDesk);
  const activeId = openedId ?? (wide ? onDesk : null);

  // The next expense is loaded beforehand and opens at once
  const nextId = activeId === null ? null : nextInQueue(waiting, activeId);
  useEffect(() => {
    if (nextId !== null) void queryClient.prefetchQuery(expenseQuery(nextId));
  }, [nextId, queryClient]);

  function decided(id: number, decision: DecisionKind) {
    leave([id]);
    void queryClient.invalidateQueries({ queryKey: ['expense', id] });
    showToast({ approve: t('Expense #{{id}} approved.', { id }), reject: t('Expense #{{id}} rejected.', { id }), ask: t('Your question about expense #{{id}} is sent.', { id }) }[decision]);
    const next = wide ? nextId : null; // on a phone the pile is shown again
    void navigate({ pathname: next === null ? '/approvals' : `/approvals/${next}`, search: location.search }, { replace: wide });
    desk.current?.focus(); // the pressed button is gone, so a keyboard continues from the desk
  }

  const selected = waiting.filter((d) => selectedIds.has(d.id) && canBulkApprove(d));
  const selectedSum = formatMoney(totalAmount(selected));

  // Each one is approved separately: the server checks the rules and the version of each, and the failed ones stay in the list.
  const approveMany = useMutation({
    mutationFn: async (list: readonly ApprovalQueueItem[]) => {
      const ok: number[] = [];
      const failed: string[] = [];
      for (const d of list) {
        try {
          await ensureOk(api.POST('/api/v1/approvals/{expenseId}/approve', { params: { path: { expenseId: d.id } }, body: { comment: null, rowVersion: d.rowVersion } }));
          ok.push(d.id);
        } catch (error) {
          failed.push(`#${d.id} – ${errorMessage(error)}`);
        }
      }
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      setSelectedIds(new Set());
      leave(ok);
      if (openedId !== null && ok.includes(openedId)) void navigate({ pathname: '/approvals', search: location.search }, { replace: true });
      const done = ok.length > 0 ? t('Approved: {{count}} expenses.', { count: ok.length }) : '';
      showToast(failed.length > 0 ? `${done} ${t('Not approved: {{list}}', { list: failed.join(' ') })}`.trim() : done, failed.length > 0 ? 'danger' : 'success');
    },
  });

  // Narrow screen, one expense is open
  if (!wide && openedId !== null) {
    return (
      <>
        <BackLink to={`/approvals${location.search}`}>{t('Approvals')}</BackLink>
        <PageHeader title={t('Expense #{{id}}', { id: openedId })} />
        <Decision id={openedId} inQueue={items.find((i) => i.id === openedId)} onDecided={(d) => decided(openedId, d)} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('Approvals')}
        actions={<QueueToolbar label={t('Approval queue filters')} placeholder={t('No., employee, vendor, project')} items={items} filters={filters} update={update} />}
      />

      {shown.length === 0 && openedId === null ? (
        <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
      ) : (
        <div className="approve" ref={desk} tabIndex={-1}>
          <QueueList items={shown} knownIds={knownIds} activeId={activeId} leavingIds={leavingIds} selectedIds={selectedIds} onSelect={setSelectedIds} />
          {wide && activeId !== null && <Decision id={activeId} inQueue={items.find((i) => i.id === activeId)} onDecided={(d) => decided(activeId, d)} />}
        </div>
      )}

      {/* The selected expenses can be approved with one click */}
      <SelectionBar count={selected.length} summary={t('{{count}} selected, {{selectedSum}} in total', { count: selected.length, selectedSum })} onClear={() => setSelectedIds(new Set())}>
        <ConfirmButton
          label={approveMany.isPending ? t('Approving…') : t('Approve all')}
          className="button button-main button-small"
          confirmClassName="button button-main"
          confirmLabel={t('Approve all')}
          disabled={approveMany.isPending}
          question={t('Approve {{count}} expenses, {{total}} in total? All have a document and no warnings. Accounting pays them next.', { count: selected.length, total: selectedSum })}
          onConfirm={() => approveMany.mutate(selected)}
        />
      </SelectionBar>
    </>
  );
}
