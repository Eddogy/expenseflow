import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { auditQuery, auditUsersQuery } from '../../api/queries.ts';
import { ActiveFilters, type FilterChip } from '../../components/ActiveFilters.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { auditActionLabel, auditActions, entityTypeLabel } from '../../features/audit/auditActions.ts';
import { FilterPanel } from '../../features/expenses/FilterPanel.tsx';
import { parseIso } from '../../lib/dates.ts';
import { formatDateTime } from '../../lib/format.ts';
import { readPageSize } from '../../lib/pagination.ts';

// The audit log, read only. The server filters and pages it, because the log keeps growing.

const DEFAULT_PAGE_SIZE = 50;
const isAction = (value: string): boolean => (auditActions as readonly string[]).includes(value);
// Only a real date is accepted (not 2026-13-45), as in the calendar
const readDate = (value: string): string => (parseIso(value) === null ? '' : value);

export function AuditLogPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();

  // Anybody can change the address, so invalid values are ignored (the server checks the user's Id).
  const from = readDate(params.get('from') ?? '');
  const to = readDate(params.get('to') ?? '');
  const user = params.get('user') ?? '';
  const actionParam = params.get('action') ?? '';
  const action = isAction(actionParam) ? actionParam : '';
  const pageParam = params.get('page') ?? '';
  const page = /^[1-9][0-9]{0,3}$/.test(pageParam) ? Number(pageParam) : 1;
  const pageSize = readPageSize(params.get('size'), DEFAULT_PAGE_SIZE);

  const users = useQuery(auditUsersQuery());
  const audit = useQuery(auditQuery({ from: from || undefined, to: to || undefined, userId: user || undefined, action: action || undefined, page, pageSize }));
  const userOptions = (users.data ?? []).map((u) => ({ value: u.id, label: u.email }));
  const userLabel = (id: string) => userOptions.find((o) => o.value === id)?.label ?? id;

  // A changed filter returns to page 1; only filled in values are written to the address
  function write(next: { from: string; to: string; user: string; action: string; page: number; size: number }) {
    const out = new URLSearchParams();
    if (next.from !== '') out.set('from', next.from);
    if (next.to !== '') out.set('to', next.to);
    if (next.user !== '') out.set('user', next.user);
    if (next.action !== '') out.set('action', next.action);
    if (next.page > 1) out.set('page', String(next.page));
    if (next.size !== DEFAULT_PAGE_SIZE) out.set('size', String(next.size));
    setParams(out, { replace: true });
  }
  const change = (patch: Partial<{ from: string; to: string; user: string; action: string }>) =>
    write({ from, to, user, action, ...patch, page: 1, size: pageSize });

  // "Clear all" removes the filters but keeps the page size
  const chips: FilterChip[] = [];
  if (from !== '') chips.push({ key: 'from', label: t('From'), value: from, onRemove: () => change({ from: '' }) });
  if (to !== '') chips.push({ key: 'to', label: t('To'), value: to, onRemove: () => change({ to: '' }) });
  if (user !== '') chips.push({ key: 'user', label: t('User'), value: userLabel(user), onRemove: () => change({ user: '' }) });
  if (action !== '') chips.push({ key: 'action', label: t('Action'), value: auditActionLabel(action), onRemove: () => change({ action: '' }) });

  return (
    <>
      <PageHeader
        title={t('Audit log')}
        subtitle={t('Who changed what and when. The log cannot be edited.')}
        actions={
          <FilterPanel activeCount={chips.length}>
            <form className="filters" aria-label={t('Audit log filters')} onSubmit={(e) => e.preventDefault()}>
              <DateField label={t('From')} value={from} max={to} onChange={(value) => change({ from: value })} />
              <DateField label={t('To')} value={to} min={from} onChange={(value) => change({ to: value })} />
              {/* There are many users, so the list has a search */}
              <Combobox label={t('User')} value={user} options={userOptions} onChange={(value) => change({ user: value })} />
              <label>
                {t('Action')}
                <select className="input" value={action} onChange={(e) => change({ action: e.target.value })}>
                  <option value="">{t('All')}</option>
                  {auditActions.map((value) => (
                    <option key={value} value={value}>
                      {auditActionLabel(value)}
                    </option>
                  ))}
                </select>
              </label>
            </form>
          </FilterPanel>
        }
      />

      <ActiveFilters chips={chips} onClear={() => change({ from: '', to: '', user: '', action: '' })} />

      {audit.isPending && <Loading />}
      {audit.isError && <ErrorNotice error={audit.error} onRetry={() => void audit.refetch()} />}
      {audit.data &&
        (audit.data.totalCount === 0 ? (
          <Empty kind={chips.length > 0 ? 'search' : 'none'}>{chips.length > 0 ? t('No entries match these filters. Change or clear them.') : t('Nothing has been changed yet. Every sign-in, submission, decision and payment will appear here.')}</Empty>
        ) : (
          <>
            <div className="table-wrap" role="region" aria-label={t('Audit log table')}>
              <table className="data table-cards audit-table">
                <thead>
                  <tr>
                    <th scope="col">{t('Time')}</th>
                    <th scope="col">{t('User')}</th>
                    <th scope="col">{t('Action')}</th>
                    <th scope="col">{t('Record')}</th>
                    <th scope="col">{t('Details of the change')}</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.items.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap card-side">{formatDateTime(e.occurredAt)}</td>
                      <td>{e.userEmail ?? <span className="muted">{t('system')}</span>}</td>
                      <td className="card-main">
                        {auditActionLabel(e.action)}
                        <span className="card-sub">{e.userEmail ?? t('system')}</span>
                      </td>
                      <td className="nowrap card-value">
                        {entityTypeLabel(e.entityType)} #{e.entityId}
                      </td>
                      <td className={e.details ? 'card-note audit-details' : 'audit-details'}>{e.details ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={audit.data.page}
              pageSize={audit.data.pageSize}
              total={audit.data.totalCount}
              onPage={(p) => write({ from, to, user, action, page: p, size: pageSize })}
              onPageSize={(size) => write({ from, to, user, action, page: 1, size })}
              defaultPageSize={DEFAULT_PAGE_SIZE}
            />
          </>
        ))}
    </>
  );
}
