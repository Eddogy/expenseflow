import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import type { AdminUser, Employee } from '../../api/types.ts';
import { useAuth } from '../../auth/useAuth.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { roleLabel } from '../../lib/labels.ts';
import { ResetLinkButton } from '../../features/account/ResetLinkButton.tsx';
import { rightsOf, rolesFor, sameRights, type Extra, type Rights } from '../../features/admin/roles.ts';

// P17: activating accounts (linked to an employee card by e-mail) and handing out rights. The server checks the rules.

export function AdminUsersPage() {
  const { t } = useTranslation();
  const users = useQuery(adminUsersQuery());
  const employees = useQuery(employeesQuery());
  const { user: me } = useAuth();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  // After any change the list is loaded again; a server error is shown above the tables
  const refresh = () => client.invalidateQueries({ queryKey: ['admin-users'] });
  const onError = (e: unknown) => setError(errorMessage(e));

  const saveRoles = useMutation({
    mutationFn: ({ id, roles }: { id: string; roles: string[] }) =>
      ensureOk(api.PUT('/api/v1/admin/users/{id}/roles', { params: { path: { id } }, body: { roles } })),
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError,
  });

  // Activating means linking with an employee (if not linked yet) and then giving roles
  const activate = useMutation({
    mutationFn: async ({ account, employeeId, rights }: { account: AdminUser; employeeId: number; rights: Rights }) => {
      if (account.employeeId === null) {
        await ensureOk(api.PUT('/api/v1/admin/users/{id}/employee', { params: { path: { id: account.id } }, body: { employeeId } }));
      }
      await ensureOk(
        api.PUT('/api/v1/admin/users/{id}/roles', { params: { path: { id: account.id } }, body: { roles: rolesFor(rights) } }),
      );
    },
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError,
  });

  if (users.isPending || employees.isPending) return <Loading />;
  if (users.isError) return <ErrorNotice error={users.error} onRetry={() => void users.refetch()} />;
  if (employees.isError) return <ErrorNotice error={employees.error} onRetry={() => void employees.refetch()} />;

  const people = employees.data;
  const subordinatesOf = (employeeId: number) => people.filter((e) => e.managerId === employeeId && e.isActive).length;
  // Waiting for activation: not linked to an employee or without a role
  const pending = users.data.filter((u) => u.employeeId === null || u.roles.length === 0);
  const active = users.data
    .filter((u) => u.employeeId !== null && u.roles.length > 0)
    .sort((x, y) => (x.employeeName ?? '').localeCompare(y.employeeName ?? '', 'lt'));
  // For a waiting account: the employee card with the same email, if the administrator has already created it
  const cardFor = (a: AdminUser): Employee | undefined =>
    people.find((e) => (a.employeeId !== null ? e.id === a.employeeId : e.email.toLowerCase() === a.email.toLowerCase() && !e.hasAccount));

  return (
    <>
      {/* "Waiting for activation" only when there are any, so that the same thing is not said twice */}
      <PageHeader title={t('Accounts and roles')} subtitle={t('Active accounts: {{count}}{{value}}', { count: active.length, value: pending.length > 0 ? t(', waiting for activation: {{count}}', { count: pending.length }) : '' })} />
      {error && (
        <Notice kind="danger" title={t('Could not save')}>
          {error}
        </Notice>
      )}

      {/* The waiting ones are at the top, because they need the administrator's action */}
      {pending.length > 0 && (
      <section className="home-section" aria-labelledby="pending-title">
        <h2 id="pending-title">{t('Waiting for activation')}</h2>
        {(
          <div className="table-wrap" role="region" aria-label={t('Waiting accounts')}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col">{t('Email')}</th>
                  <th scope="col">{t('Employee record')}</th>
                  <th scope="col">{t('Rights')}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t('Action')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pending.map((a) => (
                  <PendingRow
                    key={a.id}
                    account={a}
                    card={cardFor(a)}
                    busy={activate.isPending}
                    onActivate={(card, rights) => activate.mutate({ account: a, employeeId: card.id, rights })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      <section className="home-section" aria-labelledby="active-title">
        <h2 id="active-title">{t('Active accounts')}</h2>
        {/* An explanation of the roles; folded, so that it is not in the way */}
        <details className="hint-details">
          <summary>{t('What do the roles mean?')}</summary>
        <ul className="role-legend">
          <li>
            <b>{t('Employee')}</b> {t('– submits their own expenses. Everyone can do this.')}
          </li>
          <li>
            <b>{t('Manager')}</b> {t('– approves the expenses of their team. After giving this right, choose the manager in the records of the team members.')}
          </li>
          <li>
            <b>{t('Accountant')}</b> {t('– pays expenses and prepares reports.')} <b>{t('Administrator')}</b> {t('– manages employees and accounts. One person cannot have both of these rights.')}
          </li>
        </ul>
        </details>
        <div className="table-wrap" role="region" aria-label={t('Active accounts')}>
          <table className="data table-cards">
            <thead>
              <tr>
                <th scope="col">{t('Employee')}</th>
                <th scope="col">{t('Email (sign-in)')}</th>
                <th scope="col">{t('Position')}</th>
                <th scope="col">{t('Rights')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('Action')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {active.map((a) => (
                <ActiveRow
                  key={a.id}
                  account={a}
                  department={people.find((e) => e.id === a.employeeId)?.department}
                  subordinates={a.employeeId === null ? 0 : subordinatesOf(a.employeeId)}
                  isMe={a.id === me?.userId}
                  busy={saveRoles.isPending}
                  onSave={(rights) => saveRoles.mutate({ id: a.id, roles: rolesFor(rights) })}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

interface RightsFieldsProps {
  label: string;
  value: Rights;
  onChange: (rights: Rights) => void;
  /** A manager with people under them cannot lose the right: nobody would approve those people's expenses. */
  managerLocked?: boolean;
}

function RightsFields({ label, value, onChange, managerLocked = false }: RightsFieldsProps) {
  const { t } = useTranslation();
  return (
    <div className="rights-fields">
      <label className="checkbox" title={managerLocked ? t('First give the team another manager.') : undefined}>
        <input type="checkbox" aria-label={t('Manager: {{label}}', { label })} checked={value.manager} disabled={managerLocked} onChange={(e) => onChange({ ...value, manager: e.target.checked })} />
        {t('Manager')}
      </label>
      <select className="input" aria-label={t('Additional right: {{label}}', { label })} value={value.extra} onChange={(e) => onChange({ ...value, extra: e.target.value as Extra })}>
        <option value="">{t('No additional right')}</option>
        <option value="Accountant">{t('Accountant')}</option>
        <option value="Administrator">{t('Administrator')}</option>
      </select>
    </div>
  );
}

interface PendingRowProps {
  account: AdminUser;
  card: Employee | undefined;
  busy: boolean;
  onActivate: (card: Employee, rights: Rights) => void;
}

function PendingRow({ account: a, card, busy, onActivate }: PendingRowProps) {
  const { t } = useTranslation();
  const [rights, setRights] = useState<Rights>({ manager: false, extra: '' });
  return (
    <tr>
      <td className="card-main">
        {a.email}
        <span className="tag tag-pending">{t('Waiting for activation')}</span>
      </td>
      <td className="card-note">
        {card ? (
          <>
            {card.firstName} {card.lastName}
            <span className="muted block">
              {card.position}, {card.department}
            </span>
          </>
        ) : (
          // Without an employee card there is nothing to link with: first it must be created with the same email
          <>
            <span className="muted block">{t('There is no employee record with this email yet.')}</span>
            <Link to="/employees/new">{t('Create an employee record')}</Link>
          </>
        )}
      </td>
      <td className="card-note">{card && <RightsFields label={a.email} value={rights} onChange={setRights} />}</td>
      <td className="card-note">
        {/* Roles work only for an account linked with an employee */}
        <button type="button" className="button button-small button-main" disabled={!card || busy} onClick={() => card && onActivate(card, rights)}>
          {t('Activate')}
        </button>
      </td>
    </tr>
  );
}

interface ActiveRowProps {
  account: AdminUser;
  department: string | undefined;
  subordinates: number;
  isMe: boolean;
  busy: boolean;
  onSave: (rights: Rights) => void;
}

// "Save" appears only after a change, so the button does not repeat on every row
function ActiveRow({ account: a, department, subordinates, isMe, busy, onSave }: ActiveRowProps) {
  const { t } = useTranslation();
  const saved = rightsOf(a.roles);
  const [rights, setRights] = useState<Rights>(saved);
  const changed = !sameRights(rights, saved);
  return (
    <tr>
      <td className="card-main">
        {a.employeeId !== null ? <Link to={`/employees/${a.employeeId}`}>{a.employeeName}</Link> : '–'}
        {isMe && <span className="tag">{t('You')}</span>}
        {a.isLockedOut && <span className="tag tag-locked">{t('Locked')}</span>}
        {department && <span className="muted block">{department}</span>}
        <span className="card-sub">{a.email}</span>
      </td>
      <td>{a.email}</td>
      <td className="card-note">
        <ul className="role-list">
          {/* Everyone is an employee, so the word is shown only when there is nothing more to say */}
          {!saved.manager && saved.extra === '' && <li>{t('Employee')}</li>}
          {saved.manager && a.employeeId !== null && (
            <li className="role-manager">
              <Link to={`/employees/${a.employeeId}`} title={t('Open the record with the list of team members')}>
                {t('Manager')} · {subordinates === 0 ? t('no team yet') : t('team of {{count}}', { count: subordinates })}
              </Link>
            </li>
          )}
          {saved.extra !== '' && <li className="role-extra">{roleLabel(saved.extra)}</li>}
        </ul>
      </td>
      <td className="card-note">
        {isMe ? (
          // Another administrator changes them (R20)
          <span className="muted">{t('You cannot change your own rights')}</span>
        ) : (
          <RightsFields label={a.email} value={rights} onChange={setRights} managerLocked={saved.manager && subordinates > 0} />
        )}
      </td>
      <td className="card-note">
        {changed ? (
          <button type="button" className="button button-small button-main" disabled={busy} onClick={() => onSave(rights)}>
            {t('Save')}
          </button>
        ) : (
          !isMe && <ResetLinkButton userId={a.id} person={a.employeeName ?? a.email} />
        )}
      </td>
    </tr>
  );
}
