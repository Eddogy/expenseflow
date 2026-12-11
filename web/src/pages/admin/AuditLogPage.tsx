import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { auditQuery, auditUsersQuery } from '../../api/queries.ts';
import { ActiveFilters, type FilterChip } from '../../components/ActiveFilters.tsx';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { AUDIT_ACTIONS, entityTypeLabel } from '../../features/audit/auditActions.ts';
import { parseIso } from '../../lib/dates.ts';
import { formatDateTime } from '../../lib/format.ts';
import { readPageSize } from '../../lib/pagination.ts';

// P21: audito žurnalas (R18), tik skaitymas. Filtruoja ir puslapiuoja serveris, nes žurnalas nuolat auga.

const DEFAULT_PAGE_SIZE = 50;
const isAction = (value: string): boolean => (AUDIT_ACTIONS as readonly string[]).includes(value);
// Tinka tik tikra data (2026-13-45 – ne), kaip ir kalendoriuje
const readDate = (value: string): string => (parseIso(value) === null ? '' : value);

export function AuditLogPage() {
  const [params, setParams] = useSearchParams();

  // Adresą gali pakeisti bet kas, todėl netinkamos reikšmės ignoruojamos (naudotojo Id tikrina serveris).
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

  // Keičiant filtrą grįžtama į 1 puslapį; tik užpildytos reikšmės rašomos į adresą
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

  // „Išvalyti viską“ nuima filtrus, bet palieka puslapio dydį
  const chips: FilterChip[] = [];
  if (from !== '') chips.push({ key: 'from', label: 'Nuo', value: from, onRemove: () => change({ from: '' }) });
  if (to !== '') chips.push({ key: 'to', label: 'Iki', value: to, onRemove: () => change({ to: '' }) });
  if (user !== '') chips.push({ key: 'user', label: 'Naudotojas', value: userLabel(user), onRemove: () => change({ user: '' }) });
  if (action !== '') chips.push({ key: 'action', label: 'Veiksmas', value: action, onRemove: () => change({ action: '' }) });

  return (
    <>
      <PageHeader title="Audito žurnalas" subtitle="Kas, kada ir ką pakeitė. Žurnalo keisti negalima." />

      <form className="filters" onSubmit={(e) => e.preventDefault()}>
        <DateField label="Nuo" value={from} max={to} onChange={(value) => change({ from: value })} />
        <DateField label="Iki" value={to} min={from} onChange={(value) => change({ to: value })} />
        {/* Naudotojų daug – sąrašas su paieška */}
        <Combobox label="Naudotojas" value={user} options={userOptions} onChange={(value) => change({ user: value })} />
        <label>
          Veiksmas
          <select className="input" value={action} onChange={(e) => change({ action: e.target.value })}>
            <option value="">Visi</option>
            {AUDIT_ACTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </form>

      <ActiveFilters chips={chips} onClear={() => change({ from: '', to: '', user: '', action: '' })} />

      {audit.isPending && <Loading />}
      {audit.isError && <ErrorNotice error={audit.error} onRetry={() => void audit.refetch()} />}
      {audit.data &&
        (audit.data.totalCount === 0 ? (
          <Empty>Pagal pasirinktus filtrus įrašų nerasta. Pakeiskite arba išvalykite filtrus.</Empty>
        ) : (
          <>
            <div className="table-wrap" role="region" aria-label="Audito žurnalo lentelė">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Laikas</th>
                    <th scope="col">Naudotojas</th>
                    <th scope="col">Veiksmas</th>
                    <th scope="col">Įrašas</th>
                    <th scope="col">Detalės</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.items.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap">{formatDateTime(e.occurredAt)}</td>
                      <td>{e.userEmail ?? <span className="muted">sistema</span>}</td>
                      <td>{e.action}</td>
                      <td className="nowrap">
                        {entityTypeLabel(e.entityType)} #{e.entityId}
                      </td>
                      <td>{e.details ?? '–'}</td>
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
