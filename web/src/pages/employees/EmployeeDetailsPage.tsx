import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { employeesQuery } from '../../api/queries.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { InactiveTag } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Email } from '../../components/Email.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { AccountSheet } from '../../features/employees/AccountSheet.tsx';
import { formatDate, formatIban } from '../../lib/format.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One person: who they are on the left, how they sign in and what they may do on the right.
// A person with expenses cannot be deleted, only made inactive.
export function EmployeeDetailsPage() {
  const { t } = useTranslation();
  const id = useIdParam();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The same list as on the list page, so it comes from the cache
  const query = useQuery(employeesQuery());
  const employee = id === null ? undefined : query.data?.find((e) => e.id === id);
  const employeeId = id ?? 0;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['employees'] });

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

  return (
    <>
      <BackLink to="/employees">{t('All people')}</BackLink>

      <PageHeader
        title={fullName}
        subtitle={
          <>
            {employee.position}
            <InactiveTag active={employee.isActive} />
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

      <div className="record">
        <section className="sheet record-sheet">
          <dl className="lines">
            <div>
              <dt>{t('Email')}</dt>
              <dd>
                <Email address={employee.email} />
              </dd>
            </div>
            <div>
              <dt>{t('Phone')}</dt>
              <dd>{employee.phone || '–'}</dd>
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
                  <Link to={`/employees/${employee.managerId}`}>
                    {employee.managerName}
                  </Link>
                )}
              </dd>
            </div>
            {/* Only for managers: for others an empty "–" would say nothing */}
            {subordinates.length > 0 && (
              <div>
                <dt>{t('Team')}</dt>
                <dd className="names">
                  {subordinates.map((s) => (
                    <Link key={s.id} to={`/employees/${s.id}`}>
                      {s.firstName} {s.lastName}
                    </Link>
                  ))}
                </dd>
              </div>
            )}
            <div>
              <dt>{t('IBAN')}</dt>
              <dd className="mono">{formatIban(employee.iban) || '–'}</dd>
            </div>
            <div>
              <dt>{t('Hired')}</dt>
              <dd>{employee.hireDate ? formatDate(employee.hireDate) : '–'}</dd>
            </div>
            <div>
              <dt>{t('Number of expenses')}</dt>
              <dd>{employee.expenseCount}</dd>
            </div>
          </dl>
        </section>
        <AccountSheet person={employee} team={subordinates.filter((s) => s.isActive).length} />
      </div>
      {/* There is no list of expenses: the administrator does not need it (least privilege), the number is enough */}
    </>
  );
}
