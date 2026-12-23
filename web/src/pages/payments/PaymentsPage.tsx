import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { TextKey } from '../../i18n/index.ts';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { paymentsQuery } from '../../api/queries.ts';
import type { PaymentItem } from '../../api/types.ts';
import { usePersonId } from '../../auth/useAuth.ts';
import { ActiveFilters, type FilterChip } from '../../components/ActiveFilters.tsx';
import { WarningList } from '../../components/Badges.tsx';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { AccessDenied } from '../../components/RequireRole.tsx';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { BankPayBar } from '../../features/payments/BankPayment.tsx';
import { SearchField } from '../../features/expenses/SearchField.tsx';
import { countPaymentFilters, filterPayments, totalCents, type PaymentFilters, type PaymentSort } from '../../features/payments/filterPayments.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatDateTime, formatIban, formatMoney } from '../../lib/format.ts';
import { parseId } from '../../lib/params.ts';

// Approved but unpaid expenses. Paid through the bank or by typing in a payment number.
// The server checks the rules; the filters live in the address, so that they survive "Back".
export function PaymentsPage() {
  const { t } = useTranslation();
  const query = useQuery(paymentsQuery());
  if (query.isPending) return <><PageHeader title={t('Payments')} /><Loading /></>;
  // An ordinary manager (not the director) gets a 403
  if (query.error instanceof ApiError && query.error.status === 403) return <AccessDenied />;
  if (query.isError) return <><PageHeader title={t('Payments')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <PaymentsView items={query.data} />;
}

const sortLabels: Record<PaymentSort, TextKey> = {
  oldest: 'Oldest first',
  newest: 'Newest first',
  amountDesc: 'Highest amount',
  amountAsc: 'Lowest amount',
};
const isSort = (v: string | null): v is PaymentSort => v !== null && v in sortLabels;

/** Filters from the address (?q=…&emp=…) and changing them. replace: true – letters of the search do not add "Back" steps. */
function usePaymentFilters() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const filters: PaymentFilters = {
    search: params.get('q') ?? '',
    employeeId: parseId(params.get('emp') ?? ''),
    payableOnly: params.get('mine') === '1',
    warningsOnly: params.get('warn') === '1',
    sort: isSort(sort) ? sort : 'oldest',
  };

  const update = (patch: Partial<PaymentFilters>) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    if (next.search.trim() !== '') p.set('q', next.search);
    if (next.employeeId !== null) p.set('emp', String(next.employeeId));
    if (next.payableOnly) p.set('mine', '1');
    if (next.warningsOnly) p.set('warn', '1');
    if (next.sort !== 'oldest') p.set('sort', next.sort);
    setParams(p, { replace: true });
  };
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  return { filters, update, clear };
}

function PaymentsView({ items }: { items: readonly PaymentItem[] }) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where to return (lib/backTarget.ts), together with the filters in the address
  const personId = usePersonId();
  const { filters, update, clear } = usePaymentFilters();

  // The employees in the filter: only those whose expenses wait for payment
  const employeeOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of items) map.set(p.employeeId, p.employeeName);
    return [...map].map(([id, name]) => ({ value: String(id), label: name })).sort((a, b) => a.label.localeCompare(b.label, 'lt'));
  }, [items]);

  const shown = filterPayments(items, filters);
  // Without anything to say the "Notes" column would be empty, so it is not drawn
  const hasNotes = shown.some((p) => p.warnings.length > 0 || !p.canPay || p.transferSentAt);
  // The header counts only those this person may pay (like the number in the menu)
  const toPay = items.filter((p) => p.canPay);

  // Only shown and payable expenses can be selected, so an expense hidden by a filter never goes to the bank
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  const payable = shown.filter((p) => p.canPay);
  const selected = payable.filter((p) => selectedIds.has(p.id));
  const allSelected = payable.length > 0 && selected.length === payable.length;
  const toggle = (id: number, on: boolean) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const toggleAll = (on: boolean) => setSelectedIds(on ? new Set(payable.map((p) => p.id)) : new Set());

  const employeeName = employeeOptions.find((o) => o.value === String(filters.employeeId))?.label ?? '';

  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: t('Search'), value: filters.search, onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null) chips.push({ key: 'emp', label: t('Employee'), value: employeeName, onRemove: () => update({ employeeId: null }) });
  if (filters.payableOnly) chips.push({ key: 'mine', label: t('Showing'), value: t('only those I can pay'), onRemove: () => update({ payableOnly: false }) });
  if (filters.warningsOnly) chips.push({ key: 'warn', label: t('Showing'), value: t('only with warnings'), onRemove: () => update({ warningsOnly: false }) });

  return (
    <>
      <PageHeader
        title={t('Payments')}
        subtitle={toPay.length === 0 ? t('Approved expenses waiting for payment') : t('Waiting for payment: {{count}}, {{toPay}} in total', { count: toPay.length, toPay: formatMoney(totalCents(toPay) / 100) })}
        actions={
          // Selects all the shown expenses; they are sent only after a confirmation in the bar at the bottom
          payable.length > 0 && (
            <button type="button" className="button button-main" onClick={() => setSelectedIds(new Set(payable.map((d) => d.id)))}>
              <Icon name="wallet" />
              {t('Pay through the bank')}
            </button>
          )
        }
      />

      {items.length === 0 ? (
        <Empty kind="done">{t('All approved expenses are paid. New ones will appear here once managers approve them.')}</Empty>
      ) : (
        <>
          <FilterPanel activeCount={countPaymentFilters(filters)}>
            <form className="filters" aria-label={t('Payment filters')} onSubmit={(e) => e.preventDefault()}>
              <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder={t('No., employee, IBAN, vendor')} />
              <Combobox label={t('Employee')} value={filters.employeeId === null ? '' : String(filters.employeeId)} options={employeeOptions} onChange={(value) => update({ employeeId: parseId(value) })} />
              <label>
                {t('Sort by')}
                <select className="input" value={filters.sort} onChange={(e) => update({ sort: isSort(e.target.value) ? e.target.value : 'oldest' })}>
                  {Object.entries(sortLabels).map(([value, label]) => (
                    <option key={value} value={value}>{t(label)}</option>
                  ))}
                </select>
              </label>
              <label className="checkbox filters-check">
                <input type="checkbox" checked={filters.payableOnly} onChange={(e) => update({ payableOnly: e.target.checked })} />
                {t('Only those I can pay')}
              </label>
              <label className="checkbox filters-check">
                <input type="checkbox" checked={filters.warningsOnly} onChange={(e) => update({ warningsOnly: e.target.checked })} />
                {t('Only with warnings')}
              </label>
            </form>
          </FilterPanel>

          <ActiveFilters chips={chips} onClear={clear} />

          {/* How many were found and their total; a screen reader announces a changed filter */}
          <p className="queue-count" aria-live="polite">
            {shown.length === items.length ? '' : t('{{count}} of {{count2}} found, {{shown}} in total', { count: shown.length, count2: items.length, shown: formatMoney(totalCents(shown) / 100) })}
          </p>

          {/* Selecting rows brings up the bar for paying through the bank */}
          <BankPayBar selected={selected} onClear={() => setSelectedIds(new Set())} onDone={() => setSelectedIds(new Set())} />

          {shown.length === 0 ? (
            <Empty kind="search">{t('No expenses match these filters. Change or clear them.')}</Empty>
          ) : (
          <div className="table-wrap" role="region" aria-label={t('Payment table')}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col" className="check-col">
                    <input
                      type="checkbox"
                      aria-label={t('Select all shown expenses')}
                      checked={allSelected}
                      disabled={payable.length === 0}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th scope="col">{t('No.')}</th>
                  <th scope="col">{t('Date')}</th>
                  <th scope="col">{t('Employee')}</th>
                  <th scope="col">{t('IBAN')}</th>
                  <th scope="col">{t('Approved by')}</th>
                  <th scope="col" className="num">
                    {t('Amount')}
                  </th>
                  {hasNotes && <th scope="col">{t('Notes')}</th>}
                  <th scope="col">
                    <span className="visually-hidden">{t('By hand')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                    {/* A checkbox only for an expense this person may pay */}
                    <td className="check-col card-tick">
                      {d.canPay && (
                        <input type="checkbox" aria-label={t('Select expense #{{id}} to pay through the bank', { id: d.id })} checked={selectedIds.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
                      )}
                    </td>
                    <td>
                      <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: d.id })}>
                        #{d.id}
                      </Link>
                    </td>
                    <td className="nowrap card-side">{formatDate(d.expenseDate)}</td>
                    <td className="card-main nowrap">
                      {d.employeeName}
                      <span className="card-sub iban">{formatIban(d.iban)}</span>
                    </td>
                    {/* The IBAN in groups of 4 is easier to compare with a bank transfer */}
                    <td className="iban" data-copy>{formatIban(d.iban)}</td>
                    <td className="nowrap">
                      <div>
                        {d.approverName ?? '–'}
                        <span className="muted block">{d.approvedAt ? formatDateTime(d.approvedAt) : ''}</span>
                      </div>
                    </td>
                    <td className="num card-value">{formatMoney(d.amount)}</td>
                    {hasNotes && (
                      <td className="card-note">
                        {d.transferSentAt && (
                          <p className="transfer-open">
                            <Icon name="history" />
                            {t('The bank has not answered yet (sent {{transferSentAt}}). Select it and send again: the bank will not pay twice.', { transferSentAt: formatDateTime(d.transferSentAt) })}
                          </p>
                        )}
                        {!d.canPay && (
                          <span className="muted">
                            {d.employeeId === personId ? t('Your own expense – someone else has to mark it as paid.') : t('You approved this expense, so you cannot pay it.')}
                          </span>
                        )}
                        <WarningList warnings={d.warnings} />
                      </td>
                    )}
                    <td className="row-action-cell card-note">{d.canPay && !d.transferSentAt && <PayForm item={d} />}</td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <p className="field-hint">
            {t('Normally use "Pay through the bank": the system records the number itself. Enter it by hand only if the money was paid another way, for example in cash (3–50 capital letters, digits, "-" or "/").')}
          </p>
        </>
      )}
    </>
  );
}

/** A payment number typed by hand in the row; folded, because usually the bank pays. */
function PayForm({ item }: { item: PaymentItem }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [reference, setReference] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const pay = useMutation({
    mutationFn: () =>
      ensureOk(
        api.POST('/api/v1/payments/{expenseId}', {
          params: { path: { expenseId: item.id } },
          // The version is the one the accountant saw
          body: { paymentReference: reference.trim().toUpperCase(), rowVersion: item.rowVersion },
        }),
      ),
    onSuccess: async () => {
      // A paid expense leaves the list, so the related queries are refreshed
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['expense', item.id] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
    },
  });

  const fieldError = pay.error instanceof ApiError ? pay.error.fieldErrors['paymentReference']?.join(' ') : undefined;
  const generalError = pay.isError && !fieldError ? errorMessage(pay.error) : undefined;
  const conflict = pay.error instanceof ApiError && pay.error.status === 409;

  if (!open) {
    return (
      <button type="button" className="button button-small button-quiet pay-open" aria-label={t('Enter no. for expense #{{id}}', { id: item.id })} onClick={() => setOpen(true)}>
        <Icon name="pen" />
        {t('Enter no.')}
      </button>
    );
  }

  return (
    <form
      className="pay-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate();
      }}
    >
      <input
        className="input upper"
        type="text"
        maxLength={50}
        autoComplete="off"
        autoCapitalize="characters" // iPhone: capital letters without Shift, no autocorrect and no dictionary
        autoCorrect="off"
        spellCheck={false}
        aria-label={t('Payment no. for expense #{{id}}', { id: item.id })}
        aria-invalid={fieldError !== undefined}
        placeholder={t('Payment no.')}
        ref={input}
        value={reference}
        onChange={(e) => setReference(e.target.value)}
      />
      <button type="submit" className="button button-small button-second" disabled={pay.isPending}>
        {t('Mark as paid')}
      </button>
      {fieldError && (
        <p className="field-error" role="alert">
          {fieldError}
        </p>
      )}
      {generalError && (
        <p className="field-error" role="alert">
          {generalError}
          {conflict && (
            <>
              {' '}
              <button type="button" className="button button-small button-second" onClick={() => { pay.reset(); void queryClient.invalidateQueries({ queryKey: ['payments'] }); }}>
                {t('Refresh')}
              </button>
            </>
          )}
        </p>
      )}
    </form>
  );
}
