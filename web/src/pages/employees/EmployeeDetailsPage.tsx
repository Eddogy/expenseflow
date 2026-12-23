import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import { ActiveBadge } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { formatDate, formatIban } from '../../lib/format.ts';
import { roleLabel } from '../../lib/labels.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One employee. A person with expenses cannot be deleted, only made inactive.
export function EmployeeDetailsPage() {
  const { t } = useTranslation();
  const id = useIdParam();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The same list as on the list page, so it comes from the cache
  const query = useQuery(employeesQuery());
  // The accounts, so that the link between a person and their sign-in is visible in one place
  const accountsQuery = useQuery(adminUsersQuery());
  const employee = id === null ? undefined : query.data?.find((e) => e.id === id);
  const employeeId = id ?? 0;

  // The projects are refreshed too, because they show the manager's name
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['employees'] }), queryClient.invalidateQueries({ queryKey: ['projects'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/employees/{id}', { params: { path: { id: employeeId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/employees', { state: { flash: t('Employee deleted.') } });
    },
  });

  const deactivate = useMutation({
    // PUT changes all fields, so the current data is sent with isActive = false
    mutationFn: () => {
      if (!employee) throw new Error(t('The employee is not loaded.'));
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
      void navigate(`/employees/${employeeId}`, { state: { flash: t('Employee deactivated.') } });
    },
  });

  if (id === null) return <NotFoundPage />;
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  if (employee === undefined) return <NotFoundPage />;
  const employees = query.data;
  const actionError = remove.error ?? deactivate.error;

  const fullName = `${employee.firstName} ${employee.lastName}`;
  // The people of this manager's own team
  const subordinates = employees.filter((e) => e.managerId === employee.id);
  // A linked account, or one waiting for activation (found by email)
  const account = accountsQuery.data?.find((a) => a.employeeId === employee.id) ?? accountsQuery.data?.find((a) => a.email.toLowerCase() === employee.email.toLowerCase());

  return (
    <>
      <Link to="/employees" className="back-link">
        <span aria-hidden="true">←</span> {t('All employees')}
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
            <Link to={`/employees/${employee.id}/edit`} className="button button-second">
              {t('Edit')}
            </Link>
            {employee.expenseCount === 0 ? (
              <ConfirmButton label={t('Delete')} question={t('Delete employee "{{fullName}}"? This cannot be undone.', { fullName })} disabled={remove.isPending} onConfirm={() => remove.mutate()} />
            ) : (
              employee.isActive && (
                <ConfirmButton
                  label={t('Deactivate')}
                  question={t('Deactivate employee "{{fullName}}"? They have expenses, so they cannot be deleted. They will no longer be able to sign in or submit expenses.', { fullName })}
                  disabled={deactivate.isPending}
                  onConfirm={() => deactivate.mutate()}
                />
              )
            )}
          </>
        }
      />
      {actionError && (
        <Notice kind="danger" title={t('The action failed')}>
          {errorMessage(actionError)}
        </Notice>
      )}

      <section className="facts">
        <dl className="facts-list">
          <div>
            <dt>{t('Email')}</dt>
            <dd>{employee.email}</dd>
          </div>
          <div>
            <dt>{t('Phone')}</dt>
            <dd>{employee.phone}</dd>
          </div>
          {/* The position is already in the header */}
          <div>
            <dt>{t('Department')}</dt>
            <dd>{employee.department}</dd>
          </div>
          <div>
            <dt>{t('Manager')}</dt>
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
          {/* Only for managers: for others an empty "–" would say nothing */}
          {subordinates.length > 0 && (
            <div className="span-all">
              <dt>{t('Team')}</dt>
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
            <dt>{t('IBAN')}</dt>
            <dd className="mono">{formatIban(employee.iban)}</dd>
          </div>
          <div>
            <dt>{t('Hired')}</dt>
            <dd>{formatDate(employee.hireDate)}</dd>
          </div>
          <div>
            <dt>{t('Number of expenses')}</dt>
            <dd>{employee.expenseCount}</dd>
          </div>
          <div>
            <dt>{t('Account')}</dt>
            <dd>
              {account === undefined ? (
                <span className="muted">{t('Not registered yet')}</span>
              ) : account.employeeId === null ? (
                <Link to="/admin/users">{t('Waiting for activation')}</Link>
              ) : (
                <>
                  {account.roles.map(roleLabel).join(', ')}
                  {account.isLockedOut && <span className="tag tag-locked">{t('Locked')}</span>}
                  <Link to="/admin/users" className="block">
                    {t('Change roles')}
                  </Link>
                </>
              )}
            </dd>
          </div>
        </dl>
      </section>
      {/* There is no list of expenses: the administrator does not need it (least privilege), the number is enough */}
    </>
  );
}
