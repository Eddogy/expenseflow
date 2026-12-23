import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/errors.ts';
import { paymentsQuery } from '../../api/queries.ts';
import type { PaymentItem } from '../../api/types.ts';
import { usePersonId } from '../../auth/useAuth.ts';
import { WarningList } from '../../components/Badges.tsx';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { AccessDenied } from '../../components/RequireRole.tsx';
import { PaymentOrder } from '../../features/payments/PaymentOrder.tsx';
import { filterQueue, totalAmount } from '../../features/queue/filterQueue.ts';
import { QueueToolbar } from '../../features/queue/QueueToolbar.tsx';
import { useQueueFilters } from '../../features/queue/useQueueFilters.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatDateTime, formatDay, formatIban, formatMoney } from '../../lib/format.ts';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';

// Approved expenses that wait for money: ticked on the left, they add up in the payment order on the right.
// The server checks the rules (who may pay what); the page only follows its canPay.
export function PaymentsPage() {
  const { t } = useTranslation();
  const query = useQuery(paymentsQuery());
  const header = <PageHeader title={t('Payments')} />;
  if (query.isPending) return <>{header}<Loading /></>;
  // An ordinary manager (not the director) gets a 403
  if (query.error instanceof ApiError && query.error.status === 403) return <AccessDenied />;
  if (query.isError) return <>{header}<ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <PaymentsView items={query.data} />;
}

function PaymentsView({ items }: { items: readonly PaymentItem[] }) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where to return, together with the filters in the address
  const wide = useMediaQuery('(min-width: 1081px)'); // the same width as in queues.css
  const { filters, update } = useQueueFilters();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(() => new Set());

  // Only shown and payable expenses can be selected, so an expense hidden by a filter never goes to the bank
  const shown = filterQueue(items, filters);
  const payable = shown.filter((p) => p.canPay);
  const selected = payable.filter((p) => selectedIds.has(p.id));
  const payment = <PaymentOrder selected={selected} payable={payable} onSelect={setSelectedIds} wide={wide} />;
  const order = wide ? <div className="pay-side">{payment}</div> : payment;

  // The sentence under the title: everybody this person can pay, also when a filter hides them
  const waiting = items.filter((p) => p.canPay);
  const days = waiting.map((p) => formatDay(p.approvedAt)).sort();

  const toggle = (id: number, on: boolean) => {
    const next = new Set(selectedIds);
    if (on) next.add(id);
    else next.delete(id);
    setSelectedIds(next);
  };

  if (items.length === 0) {
    return (
      <>
        <PageHeader title={t('Payments')} />
        {/* After the last payment the answer of the bank stays on the screen */}
        <div className="pay">
          <Empty kind="done">{t('All approved expenses are paid. New ones will appear here once managers approve them.')}</Empty>
          {order}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('Payments')}
        subtitle={waiting.length > 0 && t('{{count}} people wait for their money, the first since {{date}}.', { count: new Set(waiting.map((p) => p.employeeId)).size, date: days[0] ?? '' })}
        actions={<QueueToolbar label={t('Payment filters')} placeholder={t('No., employee, IBAN, vendor')} items={items} filters={filters} update={update} />}
      />
      <div className="pay">
        <div className="pay-list">
          <div className="queue-head">
            <input
              type="checkbox"
              aria-label={t('Select all shown expenses')}
              checked={payable.length > 0 && selected.length === payable.length}
              disabled={payable.length === 0}
              onChange={(e) => setSelectedIds(e.target.checked ? new Set(payable.map((p) => p.id)) : new Set())}
            />
            {/* A screen reader announces how many are left after a filter */}
            <span aria-live="polite">{t('{{count}} expenses', { count: shown.length })}</span>
            <b>{formatMoney(totalAmount(shown))}</b>
          </div>
          {shown.length === 0 ? (
            <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
          ) : (
            <div className="table-wrap" role="region" aria-label={t('Payment table')}>
              <table className="data table-cards pay-table">
                <thead className="visually-hidden">
                  <tr>
                    <th scope="col">{t('Select')}</th>
                    <th scope="col">{t('Employee and IBAN')}</th>
                    <th scope="col" className="pay-vendor">{t('Vendor')}</th>
                    <th scope="col">{t('Date')}</th>
                    <th scope="col">{t('No.')}</th>
                    <th scope="col">{t('Amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <PaymentRow key={p.id} item={p} state={cameFrom(location)} selected={selected.includes(p)} onToggle={(on) => toggle(p.id, on)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {order}
      </div>
    </>
  );
}

function PaymentRow({ item: p, state, selected, onToggle }: { item: PaymentItem; state: ReturnType<typeof cameFrom>; selected: boolean; onToggle: (on: boolean) => void }) {
  const { t } = useTranslation();
  const isOwn = p.employeeId === usePersonId();
  const to = `/expenses/${p.id}`;
  return (
    <ClickableRow to={to} state={state} className={selected ? 'is-selected' : undefined}>
      {/* A checkbox only for an expense this person may pay */}
      <td className="check-col card-tick">{p.canPay && <input type="checkbox" aria-label={t('Select expense #{{id}}', { id: p.id })} checked={selected} onChange={(e) => onToggle(e.target.checked)} />}</td>
      {/* The IBAN in groups of 4 is easier to compare with a bank transfer */}
      <td className="card-main">
        <strong>{p.employeeName}</strong>
        <span className="iban block">{formatIban(p.iban)}</span>
        {p.transferSentAt && (
          <p className="transfer-open">
            <Icon name="history" />
            {t('The bank has not answered yet (sent {{transferSentAt}}). Select it and send again: the bank will not pay twice.', { transferSentAt: formatDateTime(p.transferSentAt) })}
          </p>
        )}
        {!p.canPay && <span className="muted block">{isOwn ? t('Your own expense – someone else has to mark it as paid.') : t('You approved this expense, so you cannot pay it.')}</span>}
        <WarningList warnings={p.warnings} />
      </td>
      <td className="pay-vendor">
        {p.vendorName}
        <span className="muted block">{t('Approved by {{name}}', { name: p.approverName ?? '–' })}</span>
      </td>
      <td className="nowrap card-side">{formatDate(p.expenseDate)}</td>
      <td>
        <Link to={to} state={state} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: p.id })}>
          #{p.id}
        </Link>
      </td>
      <td className="num card-value">{formatMoney(p.amount)}</td>
    </ClickableRow>
  );
}
