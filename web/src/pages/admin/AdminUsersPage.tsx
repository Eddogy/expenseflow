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

// P17: paskyrų aktyvavimas (susiejimas su darbuotojo kortele pagal el. paštą) ir papildomos teisės; taisykles tikrina serveris.

type Extra = '' | 'Buhalteris' | 'Administratorius';
const extraOf = (a: AdminUser): Extra => (a.roles.includes('Administratorius') ? 'Administratorius' : a.roles.includes('Buhalteris') ? 'Buhalteris' : '');

/** Vaidmenys, kuriuos siunčiame serveriui: esami (vadovo ir darbuotojo nelieskome) + pasirinkta papildoma teisė. */
function rolesWithExtra(current: readonly string[], extra: Extra): string[] {
  const base = current.filter((r) => r !== 'Buhalteris' && r !== 'Administratorius');
  const roles = extra === '' ? base : [...base, extra];
  return roles.length > 0 ? roles : ['Darbuotojas'];
}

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
    mutationFn: async ({ account, employeeId, extra }: { account: AdminUser; employeeId: number; extra: Extra }) => {
      if (account.employeeId === null) {
        await ensureOk(api.PUT('/api/v1/admin/users/{id}/employee', { params: { path: { id: account.id } }, body: { employeeId } }));
      }
      await ensureOk(
        api.PUT('/api/v1/admin/users/{id}/roles', { params: { path: { id: account.id } }, body: { roles: rolesWithExtra(account.roles, extra) } }),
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
                  <th scope="col">Papildoma teisė</th>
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
                    onActivate={(card, extra) => activate.mutate({ account: a, employeeId: card.id, extra })}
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
        {/* Kad „Vadovas“ ir „Papildoma teisė: Nėra“ neatrodytų prieštaringi; suskleista, kad netrukdytų žinantiems */}
        <details className="hint-details">
          <summary>Ką reiškia vaidmenys?</summary>
        <ul className="role-legend">
          <li>
            <b>Darbuotojas</b> – kiekvienas naudotojas (rodomas tik tiems, kurie neturi kitos rolės).
          </li>
          <li>
            <b>Vadovas</b> – tas, kuriam darbuotojų kortelėse priskirti pavaldiniai; čia nekeičiamas.
          </li>
          <li>
            <b>Papildoma teisė</b> – buhalterio arba administratoriaus (ne abi); ją suteikia administratorius šioje lentelėje.
          </li>
        </ul>
        </details>
        <div className="table-wrap" role="region" aria-label="Aktyvios paskyros">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Darbuotojas</th>
                <th scope="col">El. paštas (prisijungimas)</th>
                <th scope="col">Rolės</th>
                <th scope="col">Papildoma teisė</th>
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
                  onSave={(extra) => saveRoles.mutate({ id: a.id, roles: rolesWithExtra(a.roles, extra) })}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// Buhalteris arba administratorius, ne abu: kas kuria darbuotojus ir jų IBAN, tas negali ir mokėti (pareigų atskyrimas)
function ExtraRoleSelect({ label, value, onChange }: { label: string; value: Extra; onChange: (extra: Extra) => void }) {
  return (
    <select className="input" aria-label={`Papildoma teisė: ${label}`} value={value} onChange={(e) => onChange(e.target.value as Extra)}>
      <option value="">Nėra</option>
      <option value="Buhalteris">Buhalteris</option>
      <option value="Administratorius">Administratorius</option>
    </select>
  );
}

interface PendingRowProps {
  account: AdminUser;
  card: Employee | undefined;
  busy: boolean;
  onActivate: (card: Employee, extra: Extra) => void;
}

function PendingRow({ account: a, card, busy, onActivate }: PendingRowProps) {
  const [extra, setExtra] = useState<Extra>('');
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
      <td>{card && <ExtraRoleSelect label={a.email} value={extra} onChange={setExtra} />}</td>
      <td>
        {/* Vaidmenys galioja tik su darbuotoju susietai paskyrai (R20) */}
        <button type="button" className="btn btn-sm btn-primary" disabled={!card || busy} onClick={() => card && onActivate(card, extra)}>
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
  onSave: (extra: Extra) => void;
}

// „Išsaugoti“ rodomas tik pakeitus vaidmenį, kad mygtukas nesikartotų kiekvienoje eilutėje
function ActiveRow({ account: a, department, subordinates, isMe, busy, onSave }: ActiveRowProps) {
  const [extra, setExtra] = useState<Extra>(extraOf(a));
  const changed = extra !== extraOf(a);
  return (
    <tr>
      <td>
        {a.employeeId !== null ? <Link to={`/employees/${a.employeeId}`}>{a.employeeName}</Link> : '–'}
        {isMe && <span className="tag">Jūs</span>}
        {a.isLockedOut && <span className="tag tag-locked">Užrakinta</span>}
        {department && <span className="muted block">{department}</span>}
      </td>
      <td>{a.email}</td>
      {/* Vadovas nustatomas pagal darbuotojų korteles (R2), todėl nuoroda veda į kortelę */}
      <td>
        <ul className="role-list">
          {/* Vadovas ar buhalteris ir taip yra darbuotojas, todėl „Darbuotojas“ – tik be kitų rolių */}
          {subordinates === 0 && extraOf(a) === '' && <li>Darbuotojas</li>}
          {subordinates > 0 && a.employeeId !== null && (
            <li className="role-manager">
              <Link to={`/employees/${a.employeeId}`} title="Atidaryti kortelę su pavaldinių sąrašu">
                Vadovas · {subordinates} {pavaldiniai(subordinates)}
              </Link>
            </li>
          )}
          {extraOf(a) !== '' && <li className="role-extra">{extraOf(a)}</li>}
        </ul>
      </td>
      <td>
        {isMe ? (
          // Savo teisių keisti negalima – jas keičia kitas administratorius (R20)
          <span className="muted">Savo teisės keisti negalite</span>
        ) : (
          <ExtraRoleSelect label={a.email} value={extra} onChange={setExtra} />
        )}
      </td>
      <td>
        {changed && (
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => onSave(extra)}>
            Išsaugoti
          </button>
        )}
      </td>
    </tr>
  );
}
