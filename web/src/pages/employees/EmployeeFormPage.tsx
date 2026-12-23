import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery, projectsQuery } from '../../api/queries.ts';
import type { AdminUser, Employee, EmployeeRequest, Project } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Field } from '../../components/Field.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { PayeePreview } from '../../features/catalog/Previews.tsx';
import { todayLt } from '../../lib/dates.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { hasValidIbanChecksum, IBAN, PHONE, WORK_EMAIL, WORK_EMAIL_DOMAIN } from '../../lib/patterns.ts';
import { wouldCreateCycle } from '../../features/employees/managerCycle.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// A new employee and correcting one. The manager set here decides who approves whose expenses.

// managerId is text ("" = no manager), because the value of <select> is always text
interface EmployeeFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  iban: string;
  hireDate: string;
  managerId: string;
  isActive: boolean;
}

export function EmployeeFormPage() {
  const { id: idParam } = useParams();
  const employeesResult = useQuery(employeesQuery());
  const projectsResult = useQuery(projectsQuery());
  const accountsResult = useQuery(adminUsersQuery()); // tells who has the manager right
  const isEdit = idParam !== undefined;
  const id = isEdit ? parseId(idParam) : null;
  if (employeesResult.isPending || projectsResult.isPending || accountsResult.isPending) return <Loading />;
  if (employeesResult.isError) return <ErrorNotice error={employeesResult.error} onRetry={() => void employeesResult.refetch()} />;
  if (projectsResult.isError) return <ErrorNotice error={projectsResult.error} onRetry={() => void projectsResult.refetch()} />;
  if (accountsResult.isError) return <ErrorNotice error={accountsResult.error} onRetry={() => void accountsResult.refetch()} />;
  const employees = employeesResult.data;
  const employee = id === null ? undefined : employees.find((e) => e.id === id);
  if (isEdit && employee === undefined) return <NotFoundPage />;
  return <EmployeeForm key={employee?.id ?? 'new'} employee={employee} employees={employees} projects={projectsResult.data} accounts={accountsResult.data} />;
}

// Form fields that the server can return an error for (shown next to the field)
const fieldNames = ['firstName', 'lastName', 'email', 'phone', 'position', 'department', 'iban', 'hireDate', 'managerId'] as const;

interface EmployeeFormProps {
  employee: Employee | undefined;
  employees: readonly Employee[];
  projects: readonly Project[];
  accounts: readonly AdminUser[];
}

function EmployeeForm({ employee, employees, projects, accounts }: EmployeeFormProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Errors that belong to no single field are shown above the form
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const today = todayLt();

  // With an account the email cannot be changed, because the account is linked by it
  const emailLocked = employee?.hasAccount === true;

  // With active people in the team the employee cannot be made inactive
  const activeSubordinates = employee === undefined ? 0 : employees.filter((e) => e.managerId === employee.id && e.isActive).length;
  const activeProjects = employee === undefined ? 0 : projects.filter((p) => p.managerId === employee.id && p.isActive).length;

  // A manager is an active person with the manager right, but not the employee themselves or someone below them.
  // The current manager stays in the list even when inactive, so the form does not lose the value.
  const managerOptions = useMemo(() => {
    const withRight = new Set(accounts.filter((a) => a.roles.includes('Manager')).map((a) => a.employeeId));
    return employees.filter(
      (m) =>
        m.id === employee?.managerId ||
        (m.isActive && withRight.has(m.id) && m.id !== employee?.id && (employee === undefined || !wouldCreateCycle(employees, employee.id, m.id))),
    );
  }, [accounts, employees, employee]);
  // Departments of the existing employees (suggestions for the field); a new one can be typed too
  const departments = useMemo(() => [...new Set(employees.map((e) => e.department))].sort((a, b) => a.localeCompare(b, 'lt')), [employees]);

  // Errors appear after clicking the button, and later as soon as the field is corrected
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<EmployeeFormValues>({
    defaultValues: employee
      ? {
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email,
          phone: employee.phone,
          position: employee.position,
          department: employee.department,
          iban: employee.iban,
          hireDate: employee.hireDate,
          managerId: employee.managerId == null ? '' : String(employee.managerId),
          isActive: employee.isActive,
        }
      : { firstName: '', lastName: '', email: '', phone: '', position: '', department: '', iban: '', hireDate: '', managerId: '', isActive: true },
    mode: 'onSubmit', reValidateMode: 'onChange',
  });

  const [firstName, lastName, iban] = useWatch({ control, name: ['firstName', 'lastName', 'iban'] });
  const backTo = employee ? `/employees/${employee.id}` : '/employees';

  // useMutation sends the data to the server: creating (POST) or changing (PUT)
  const save = useMutation({
    mutationFn: (body: EmployeeRequest) =>
      employee
        ? unwrap(api.PUT('/api/v1/employees/{id}', { params: { path: { id: employee.id } }, body }))
        : unwrap(api.POST('/api/v1/employees', { body })),
    onSuccess: async (saved) => {
      // The list of employees and the projects (they show the manager's name) are marked as out of date
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['employees'] }), queryClient.invalidateQueries({ queryKey: ['projects'] })]);
      void navigate(`/employees/${saved.id}`, { state: { flash: employee ? t('Changes saved.') : t('Employee created.') } });
    },
    onError: (error) => {
      // The server's field errors go next to the fields, the rest above the form
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // scroll to the error, so that the user sees it
    },
  });

  const submit: SubmitHandler<EmployeeFormValues> = (values) => {
    setFormErrors([]);
    save.mutate({
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim().toLowerCase(),
      phone: values.phone.replaceAll(' ', ''),
      position: values.position.trim(),
      department: values.department.trim(),
      iban: values.iban.replaceAll(' ', '').toUpperCase(), // The IBAN is saved without spaces; the groups are only on the screen
      hireDate: values.hireDate,
      managerId: values.managerId === '' ? null : Number(values.managerId),
      isActive: values.isActive,
    });
  };

  // The same rule for the name and the surname
  const nameRule = (what: string) => (v: string) => (v.trim().length >= 2 && v.trim().length <= 50) || t('{{what}}: 2 to 50 characters.', { what });


  return (
    <>
      <BackLink to={backTo}>{employee ? `${employee.firstName} ${employee.lastName}` : t('All employees')}</BackLink>
      <PageHeader title={employee ? t('Edit employee') : t('New employee')} subtitle={t('Fields marked * are required.')} />

      <div className="form-cols">
        <section className="form-page">
          <form noValidate onSubmit={handleSubmit(submit)}>
            {formErrors.length > 0 && (
              <Notice kind="danger" title={t('Could not save')}>
                {formErrors.join(' ')}
              </Notice>
            )}
            <div className="form-grid">
              <Field label={t('First name')} htmlFor="firstName" required error={errors.firstName?.message}>
                {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('firstName', { validate: nameRule(t('First name')) })} />}
              </Field>
              <Field label={t('Last name')} htmlFor="lastName" required error={errors.lastName?.message}>
                {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('lastName', { validate: nameRule(t('Last name')) })} />}
              </Field>
            </div>

            <Field
              label={t('Email')}
              htmlFor="email"
              required
              error={errors.email?.message}
              hint={
                emailLocked
                  ? t('This employee already has an account, so the email cannot be changed (the account is linked by it)')
                  : t("Work address @{{workEmailDomain}}: the employee's account will be linked to this record by it", { workEmailDomain: WORK_EMAIL_DOMAIN })
              }
            >
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  type="email"
                  autoComplete="off"
                  readOnly={emailLocked}
                  {...register('email', {
                    validate: (v) => {
                      if (emailLocked) return true; // the value is not changing, so there is nothing to check
                      const email = v.trim();
                      if (email === '') return t('Enter your email.');
                      if (!WORK_EMAIL.test(email)) return t('The email must end with @{{workEmailDomain}}.', { workEmailDomain: WORK_EMAIL_DOMAIN });
                      // The server checks whether the email is already used and shows the error next to this field
                      return true;
                    },
                  })}
                />
              )}
            </Field>

            <Field label={t('Phone')} htmlFor="phone" required error={errors.phone?.message} hint={t('International format: +370 and 8 digits, e.g. +37061234567')}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input mono"
                  type="tel"
                  autoComplete="off"
                  {...register('phone', {
                    validate: (v) => v.trim() !== '' ? PHONE.test(v.replaceAll(' ', '')) || t('Phone: +370 and 8 digits.') : t('Enter the phone number.'),
                  })}
                />
              )}
            </Field>

            <div className="form-grid">
              <Field label={t('Position')} htmlFor="position" required error={errors.position?.message}>
                {(a11y) => (
                  <input
                    {...a11y}
                    className="input"
                    autoComplete="off"
                    {...register('position', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 60) || t('The position must be 2 to 60 characters long.') })}
                  />
                )}
              </Field>
              <Field label={t('Department')} htmlFor="department" required error={errors.department?.message}>
                {(a11y) => (
                  <>
                    {/* datalist: the browser suggests the existing departments but lets the user type a new one */}
                    <input
                      {...a11y}
                      className="input"
                      list="department-options"
                      autoComplete="off"
                      {...register('department', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 60) || t('The department must be 2 to 60 characters long.') })}
                    />
                    <datalist id="department-options">
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </datalist>
                  </>
                )}
              </Field>
            </div>

            <Field
              label="IBAN"
              htmlFor="iban"
              required
              error={errors.iban?.message}
              hint={employee ? t('Bank account for reimbursements. Changes are recorded in the audit log.') : t('Bank account for reimbursements: LT and 18 digits')}
            >
              {(a11y) => (
                <input
                  {...a11y}
                  className="input upper mono"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="characters" /* iPhone: capital letters without Shift */
                  autoCorrect="off"
                  {...register('iban', {
                    // Spaces are ignored: people write an IBAN in groups of 4 (LT83 8139 …)
                    // Check digits: the mistake is noticed here and not when the bank refuses the transfer
                    validate: (v) => {
                      const iban = v.replaceAll(' ', '').toUpperCase();
                      if (v.trim() === '') return t('Enter the IBAN.');
                      if (!IBAN.test(iban)) return t('IBAN: LT and 18 digits.');
                      return hasValidIbanChecksum(iban) || t('This IBAN is not valid: the check digits do not match. Check that it was copied correctly.');
                    },
                  })}
                />
              )}
            </Field>

            <div className="form-grid">
              <div className="field">
                <Controller
                  name="hireDate"
                  control={control}
                  rules={{
                    validate: (v) => (v === '' ? t('Enter the hire date (yyyy-mm-dd).') : v <= today || t('The hire date cannot be in the future.')),
                  }}
                  render={({ field }) => <DateField label={t('Hired')} required value={field.value} onChange={field.onChange} max={today} invalid={errors.hireDate !== undefined} />}
                />
                {errors.hireDate && (
                  <p className="field-error" role="alert">
                    {errors.hireDate.message}
                  </p>
                )}
              </div>

              <Field label={t('Manager')} htmlFor="managerId" error={errors.managerId?.message} hint={t('Approves this employee\'s expenses. Someone missing? The manager right is given on the "Accounts" page.')}>
                {(a11y) => (
                  <select {...a11y} className="input" {...register('managerId')}>
                    <option value="">{t('No manager')}</option>
                    {managerOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.firstName} {m.lastName} – {m.position}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>

            {/* An inactive employee can neither sign in nor submit expenses */}
            <label className="checkbox">
              <input
                type="checkbox"
                {...register('isActive', {
                  validate: (active) =>
                    active ||
                    (activeSubordinates === 0 && activeProjects === 0) ||
                    t('Cannot be deactivated: this person is a manager (active team members: {{activeSubordinates}}, projects: {{activeProjects}}). First assign another manager.', { activeSubordinates, activeProjects }),
                })}
              /> {t('Active (can sign in and submit expenses)')}
            </label>
            {errors.isActive && (
              <p className="field-error" role="alert">
                {errors.isActive.message}
              </p>
            )}

            <div className="form-actions">
              <Link to={backTo} className="button button-quiet">
                {t('Cancel')}
              </Link>
              <button type="submit" className="button button-main" disabled={save.isPending}>
                {save.isPending ? t('Saving…') : t('Save')}
              </button>
            </div>
          </form>
        </section>
        <PayeePreview firstName={firstName} lastName={lastName} iban={iban} />
      </div>
    </>
  );
}
