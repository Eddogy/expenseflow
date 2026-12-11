import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import { ActiveBadge } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { formatDate, formatIban } from '../../lib/format.ts';
import { roleLabels } from '../../lib/labels.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// P16: darbuotojo peržiūra. Turintis išlaidų netrinamas, tik deaktyvuojamas (R16).
export function EmployeeDetailsPage() {
  const id = useIdParam();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Tas pats sąrašas kaip sąrašo puslapyje, todėl imamas iš talpyklos
  const query = useQuery(employeesQuery());
  // Paskyros – kad ryšys tarp žmogaus ir jo prisijungimo matytųsi vienoje vietoje
  const accountsQuery = useQuery(adminUsersQuery());
  const employee = id === null ? undefined : query.data?.find((e) => e.id === id);
  const employeeId = id ?? 0;

  // Projektai irgi atnaujinami, nes juose rodomas vadovo vardas
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['employees'] }), queryClient.invalidateQueries({ queryKey: ['projects'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/employees/{id}', { params: { path: { id: employeeId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/employees', { state: { flash: 'Darbuotojas ištrintas.' } });
    },
  });

  const deactivate = useMutation({
    // PUT keičia visus laukus, todėl siunčiame esamus duomenis su isActive = false
    mutationFn: () => {
      if (!employee) throw new Error('Darbuotojas neįkeltas.');
      return unwrap(
        api.PUT('/api/v1/employees/{id}', {
          params: { path: { id: employeeId } },
          body: {
            firstName: employee.firstName, lastName: employee.lastName, email: employee.email, phone: employee.phone,
            position: employee.position, department: employee.department, iban: employee.iban, hireDate: employee.hireDate,
            isActive: false, managerId: employee.managerId ?? null,
          },
        }),
      );
    },
    onSuccess: async () => {
      await refresh();
      void navigate(`/employees/${employeeId}`, { state: { flash: 'Darbuotojas deaktyvuotas.' } });
    },
  });

  if (id === null) return <NotFoundPage />;
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  if (employee === undefined) return <NotFoundPage />;
  const employees = query.data;
  const actionError = remove.error ?? deactivate.error;

  const fullName = `${employee.firstName} ${employee.lastName}`;
  // Tiesioginiai pavaldiniai (R2)
  const subordinates = employees.filter((e) => e.managerId === employee.id);
  // Susieta paskyra arba laukianti aktyvavimo (rasta pagal el. paštą)
  const account = accountsQuery.data?.find((a) => a.employeeId === employee.id) ?? accountsQuery.data?.find((a) => a.email.toLowerCase() === employee.email.toLowerCase());

  return (
    <>
      <Link to="/employees" className="back-link">
        <span aria-hidden="true">←</span> Visi darbuotojai
      </Link>

      <PageHeader
        title={fullName}
        subtitle={
          <>
            {employee.position} · <ActiveBadge active={employee.isActive} />
          </>
        }
        actions={
          <>
            <Link to={`/employees/${employee.id}/edit`} className="btn btn-ghost">
              Taisyti
            </Link>
            {employee.expenseCount === 0 ? (
              <ConfirmButton label="Ištrinti" question={`Ištrinti darbuotoją „${fullName}“? Šio veiksmo atšaukti negalima.`} disabled={remove.isPending} onConfirm={() => remove.mutate()} />
            ) : (
              employee.isActive && (
                <ConfirmButton
                  label="Deaktyvuoti"
                  question={`Deaktyvuoti darbuotoją „${fullName}“? Darbuotojas turi išlaidų, todėl ištrinti negalima. Prisijungti ir pateikti naujų išlaidų nebebus galima.`}
                  disabled={deactivate.isPending}
                  onConfirm={() => deactivate.mutate()}
                />
              )
            )}
          </>
        }
      />
      {actionError && (
        <Notice kind="danger" title="Veiksmas nepavyko">
          {errorMessage(actionError)}
        </Notice>
      )}

      <section className="facts">
        <dl className="facts-list">
          <div>
            <dt>El. paštas</dt>
            <dd>{employee.email}</dd>
          </div>
          <div>
            <dt>Telefonas</dt>
            <dd>{employee.phone}</dd>
          </div>
          {/* Pareigos jau rodomos antraštėje */}
          <div>
            <dt>Skyrius</dt>
            <dd>{employee.department}</dd>
          </div>
          <div>
            <dt>Vadovas</dt>
            <dd>
              {employee.managerId === null ? (
                '–'
              ) : (
                <Link to={`/employees/${employee.managerId}`} className="id-link">
                  {employee.managerName}
                </Link>
              )}
            </dd>
          </div>
          {/* Tik vadovams – kitiems tuščias „–“ nieko nepasakytų */}
          {subordinates.length > 0 && (
            <div className="span-all">
              <dt>Pavaldiniai</dt>
              <dd>
                {subordinates.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ', '}
                    <Link to={`/employees/${s.id}`}>
                      {s.firstName} {s.lastName}
                    </Link>
                  </span>
                ))}
              </dd>
            </div>
          )}
          <div>
            <dt>IBAN</dt>
            <dd className="mono">{formatIban(employee.iban)}</dd>
          </div>
          <div>
            <dt>Įdarbintas</dt>
            <dd>{formatDate(employee.hireDate)}</dd>
          </div>
          <div>
            <dt>Išlaidų skaičius</dt>
            <dd>{employee.expenseCount}</dd>
          </div>
          <div>
            <dt>Paskyra</dt>
            <dd>
              {account === undefined ? (
                <span className="muted">Dar neužsiregistravo</span>
              ) : account.employeeId === null ? (
                <Link to="/admin/users">Laukia aktyvavimo</Link>
              ) : (
                <>
                  {account.roles.map((r) => (Object.hasOwn(roleLabels, r) ? roleLabels[r as keyof typeof roleLabels] : r)).join(', ')}
                  {account.isLockedOut && <span className="tag tag-locked">Užrakinta</span>}
                  <Link to="/admin/users" className="block">
                    Keisti vaidmenis
                  </Link>
                </>
              )}
            </dd>
          </div>
        </dl>
      </section>
      {/* Išlaidų sąrašo nėra: administratoriui jų nereikia (mažiausių teisių principas), užtenka skaičiaus (R16) */}
    </>
  );
}
