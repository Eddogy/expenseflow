import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import type { AdminUser, Employee } from '../../api/types.ts';
import { useAuth } from '../../auth/useAuth.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ResetLinkButton } from '../../features/account/ResetLinkButton.tsx';
import { rightsOf, rolesFor, sameRights, type Extra, type Rights } from '../../features/admin/roles.ts';

// P17: activating accounts (linked to an employee card by e-mail) and handing out rights. The server checks the rules.

// Lietuviška daugiskaita: 1 pavaldinys, 2–9 pavaldiniai, 0 ir 11–19 pabaigos – pavaldinių
const pavaldiniai = (n: number) =>
  n % 10 === 1 && n % 100 !== 11 ? 'pavaldinys' : n % 10 === 0 || (n % 100 >= 11 && n % 100 <= 19) ? 'pavaldinių' : 'pavaldiniai';

export function AdminUsersPage() {
  const users = useQuery(adminUsersQuery());
  const employees = useQuery(employeesQuery());
  const { user: me } = useAuth();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  // Po bet kokio pakeitimo sąrašas atsisiunčiamas iš naujo; serverio klaida (pvz., R20) rodoma virš lentelių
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

  // Aktyvavimas = susieti su darbuotoju (jei dar nesusieta), tada suteikti vaidmenis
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
  // Laukia aktyvavimo: nesusieta su darbuotoju arba be vaidmens (R20)
  const pending = users.data.filter((u) => u.employeeId === null || u.roles.length === 0);
  const active = users.data
    .filter((u) => u.employeeId !== null && u.roles.length > 0)
    .sort((x, y) => (x.employeeName ?? '').localeCompare(y.employeeName ?? '', 'lt'));
  // Laukiančiai paskyrai – kortelė su tuo pačiu el. paštu, jei administratorius ją jau sukūrė
  const cardFor = (a: AdminUser): Employee | undefined =>
    people.find((e) => (a.employeeId !== null ? e.id === a.employeeId : e.email.toLowerCase() === a.email.toLowerCase() && !e.hasAccount));

  return (
    <>
      {/* „Laukia aktyvavimo“ – tik kai tokių yra, kad tas pats nebūtų sakoma du kartus */}
      <PageHeader title="Paskyros ir vaidmenys" subtitle={`Aktyvių paskyrų: ${active.length}${pending.length > 0 ? `, laukia aktyvavimo: ${pending.length}` : ''}`} />
      {error && (
        <Notice kind="danger" title="Nepavyko išsaugoti">
          {error}
        </Notice>
      )}

      {/* Laukiančios – viršuje, nes joms reikia administratoriaus veiksmo */}
      {pending.length > 0 && (
      <section className="home-section" aria-labelledby="pending-title">
        <h2 id="pending-title">Laukia aktyvavimo</h2>
        {(
          <div className="table-wrap" role="region" aria-label="Laukiančios paskyros">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">El. paštas</th>
                  <th scope="col">Darbuotojo kortelė</th>
                  <th scope="col">Teisės</th>
                  <th scope="col">
                    <span className="visually-hidden">Veiksmas</span>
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
        <h2 id="active-title">Aktyvios paskyros</h2>
        {/* Paaiškinimas apie vaidmenis; suskleistas, kad netrukdytų */}
        <details className="hint-details">
          <summary>Ką reiškia vaidmenys?</summary>
        <ul className="role-legend">
          <li>
            <b>Darbuotojas</b> – teikia savo išlaidas. Tai gali kiekvienas.
          </li>
          <li>
            <b>Vadovas</b> – tvirtina savo pavaldinių išlaidas. Suteikę teisę, pavaldiniams jį nurodykite darbuotojų kortelėse.
          </li>
          <li>
            <b>Buhalteris</b> – apmoka išlaidas ir rengia ataskaitas. <b>Administratorius</b> – tvarko darbuotojus ir paskyras. Abiejų teisių vienas žmogus turėti negali.
          </li>
        </ul>
        </details>
        <div className="table-wrap" role="region" aria-label="Aktyvios paskyros">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Darbuotojas</th>
                <th scope="col">El. paštas (prisijungimas)</th>
                <th scope="col">Pareigos</th>
                <th scope="col">Teisės</th>
                <th scope="col">
                  <span className="visually-hidden">Veiksmas</span>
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
  return (
    <div className="rights-fields">
      <label className="checkbox" title={managerLocked ? 'Pirmiausia pavaldiniams priskirkite kitą vadovą.' : undefined}>
        <input type="checkbox" aria-label={`Vadovas: ${label}`} checked={value.manager} disabled={managerLocked} onChange={(e) => onChange({ ...value, manager: e.target.checked })} />
        Vadovas
      </label>
      <select className="input" aria-label={`Papildoma teisė: ${label}`} value={value.extra} onChange={(e) => onChange({ ...value, extra: e.target.value as Extra })}>
        <option value="">Be papildomos teisės</option>
        <option value="Buhalteris">Buhalteris</option>
        <option value="Administratorius">Administratorius</option>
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
  const [rights, setRights] = useState<Rights>({ manager: false, extra: '' });
  return (
    <tr>
      <td>
        {a.email}
        <span className="tag tag-pending">Laukia aktyvavimo</span>
      </td>
      <td>
        {card ? (
          <>
            {card.firstName} {card.lastName}
            <span className="muted block">
              {card.position}, {card.department}
            </span>
          </>
        ) : (
          // Be kortelės susieti nėra su kuo – pirma ją reikia sukurti su tuo pačiu el. paštu
          <>
            <span className="muted block">Kortelės su šiuo el. paštu dar nėra.</span>
            <Link to="/employees/new">Sukurti darbuotojo kortelę</Link>
          </>
        )}
      </td>
      <td>{card && <RightsFields label={a.email} value={rights} onChange={setRights} />}</td>
      <td>
        {/* Vaidmenys galioja tik su darbuotoju susietai paskyrai (R20) */}
        <button type="button" className="btn btn-sm btn-primary" disabled={!card || busy} onClick={() => card && onActivate(card, rights)}>
          Aktyvuoti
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
  const saved = rightsOf(a.roles);
  const [rights, setRights] = useState<Rights>(saved);
  const changed = !sameRights(rights, saved);
  return (
    <tr>
      <td>
        {a.employeeId !== null ? <Link to={`/employees/${a.employeeId}`}>{a.employeeName}</Link> : '–'}
        {isMe && <span className="tag">Jūs</span>}
        {a.isLockedOut && <span className="tag tag-locked">Užrakinta</span>}
        {department && <span className="muted block">{department}</span>}
      </td>
      <td>{a.email}</td>
      <td>
        <ul className="role-list">
          {/* Everyone is an employee, so the word is shown only when there is nothing more to say */}
          {!saved.manager && saved.extra === '' && <li>Darbuotojas</li>}
          {saved.manager && a.employeeId !== null && (
            <li className="role-manager">
              <Link to={`/employees/${a.employeeId}`} title="Atidaryti kortelę su pavaldinių sąrašu">
                Vadovas · {subordinates === 0 ? 'be pavaldinių' : `${subordinates} ${pavaldiniai(subordinates)}`}
              </Link>
            </li>
          )}
          {saved.extra !== '' && <li className="role-extra">{saved.extra}</li>}
        </ul>
      </td>
      <td>
        {isMe ? (
          // Another administrator changes them (R20)
          <span className="muted">Savo teisės keisti negalite</span>
        ) : (
          <RightsFields label={a.email} value={rights} onChange={setRights} managerLocked={saved.manager && subordinates > 0} />
        )}
      </td>
      <td>
        {changed ? (
          <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => onSave(rights)}>
            Išsaugoti
          </button>
        ) : (
          !isMe && <ResetLinkButton userId={a.id} person={a.employeeName ?? a.email} />
        )}
      </td>
    </tr>
  );
}
