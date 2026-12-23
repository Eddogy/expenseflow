import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Controller, useForm, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery, projectsQuery } from '../../api/queries.ts';
import type { AdminUser, Employee, EmployeeRequest, Project } from '../../api/types.ts';
import { DateField } from '../../components/DateField.tsx';
import { Field } from '../../components/Field.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { todayLt } from '../../lib/dates.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { hasValidIbanChecksum, IBAN, PHONE, WORK_EMAIL, WORK_EMAIL_DOMAIN } from '../../lib/patterns.ts';
import { wouldCreateCycle } from '../../features/employees/managerCycle.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// P16: naujas darbuotojas ir taisymas. Pagal vadovą sistema žino, kas ką tvirtina (R2).

// managerId – tekstas („“ = be vadovo), nes <select> reikšmė visada tekstas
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

// Formos laukai, kuriems serveris gali grąžinti klaidą (rodoma prie lauko)
const fieldNames = ['firstName', 'lastName', 'email', 'phone', 'position', 'department', 'iban', 'hireDate', 'managerId'] as const;

interface EmployeeFormProps {
  employee: Employee | undefined;
  employees: readonly Employee[];
  projects: readonly Project[];
  accounts: readonly AdminUser[];
}

function EmployeeForm({ employee, employees, projects, accounts }: EmployeeFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Klaidos, kurių negalima priskirti vienam laukui, rodomos virš formos
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const today = todayLt();

  // Turint paskyrą el. pašto keisti negalima – paskyra siejama pagal jį
  const emailLocked = employee?.hasAccount === true;

  // Turint aktyvių pavaldinių deaktyvuoti negalima (R12, R16)
  const activeSubordinates = employee === undefined ? 0 : employees.filter((e) => e.managerId === employee.id && e.isActive).length;
  const activeProjects = employee === undefined ? 0 : projects.filter((p) => p.managerId === employee.id && p.isActive).length;

  // A manager is an active person with the manager right, but not the employee themselves or someone below them.
  // The current manager stays in the list even when inactive, so the form does not lose the value.
  const managerOptions = useMemo(() => {
    const withRight = new Set(accounts.filter((a) => a.roles.includes('Vadovas')).map((a) => a.employeeId));
    return employees.filter(
      (m) =>
        m.id === employee?.managerId ||
        (m.isActive && withRight.has(m.id) && m.id !== employee?.id && (employee === undefined || !wouldCreateCycle(employees, employee.id, m.id))),
    );
  }, [accounts, employees, employee]);
  // Skyriai – iš esamų darbuotojų (pasiūlymai laukui), bet galima įrašyti ir naują
  const departments = useMemo(() => [...new Set(employees.map((e) => e.department))].sort((a, b) => a.localeCompare(b, 'lt')), [employees]);

  // Klaidos rodomos paspaudus mygtuką, vėliau – iš karto pataisius lauką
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

  const backTo = employee ? `/employees/${employee.id}` : '/employees';

  // useMutation – siunčia duomenis serveriui: sukūrimas (POST) arba pakeitimas (PUT)
  const save = useMutation({
    mutationFn: (body: EmployeeRequest) =>
      employee
        ? unwrap(api.PUT('/api/v1/employees/{id}', { params: { path: { id: employee.id } }, body }))
        : unwrap(api.POST('/api/v1/employees', { body })),
    onSuccess: async (saved) => {
      // Darbuotojų sąrašas ir projektai (rodo vadovo vardą) pažymimi pasenusiais
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['employees'] }), queryClient.invalidateQueries({ queryKey: ['projects'] })]);
      void navigate(`/employees/${saved.id}`, { state: { flash: employee ? 'Pakeitimai išsaugoti.' : 'Darbuotojas sukurtas.' } });
    },
    onError: (error) => {
      // Serverio laukų klaidos – prie laukų; likusios – virš formos
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // nuslenkame prie klaidos, kad naudotojas ją pamatytų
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
      iban: values.iban.replaceAll(' ', '').toUpperCase(), // IBAN saugomas be tarpų, grupėmis rodomas tik ekrane
      hireDate: values.hireDate,
      managerId: values.managerId === '' ? null : Number(values.managerId),
      isActive: values.isActive,
    });
  };

  // Vardo ir pavardės taisyklė ta pati
  const nameRule = (what: string) => (v: string) => (v.trim().length >= 2 && v.trim().length <= 50) || `${what} – nuo 2 iki 50 ženklų.`;

  return (
    <>
      <Link to={backTo} className="back-link">
        <span aria-hidden="true">←</span> {employee ? `${employee.firstName} ${employee.lastName}` : 'Visi darbuotojai'}
      </Link>
      <PageHeader title={employee ? 'Darbuotojo taisymas' : 'Naujas darbuotojas'} subtitle="Laukai, pažymėti *, privalomi." />

      {/* Forma – ne atskira kortelė, o pats puslapis (form-page); siaura, nes laukų nedaug */}
      <section className="form-page narrow">
        <form noValidate onSubmit={handleSubmit(submit)}>
          {formErrors.length > 0 && (
            <Notice kind="danger" title="Nepavyko išsaugoti">
              {formErrors.join(' ')}
            </Notice>
          )}
          <div className="form-grid">
            <Field label="Vardas" htmlFor="firstName" required error={errors.firstName?.message}>
              {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('firstName', { validate: nameRule('Vardas') })} />}
            </Field>
            <Field label="Pavardė" htmlFor="lastName" required error={errors.lastName?.message}>
              {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('lastName', { validate: nameRule('Pavardė') })} />}
            </Field>
          </div>

          <Field
            label="El. paštas"
            htmlFor="email"
            required
            error={errors.email?.message}
            hint={
              emailLocked
                ? 'Šis darbuotojas jau turi paskyrą, todėl el. paštas nekeičiamas (paskyra siejama pagal jį)'
                : `Darbo adresas @${WORK_EMAIL_DOMAIN}: pagal jį darbuotojas vėliau susies savo paskyrą su šia kortele`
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
                    if (emailLocked) return true; // reikšmė nekeičiama, tikrinti nereikia
                    const email = v.trim();
                    if (email === '') return 'Įveskite el. paštą.';
                    if (!WORK_EMAIL.test(email)) return `El. paštas turi baigtis @${WORK_EMAIL_DOMAIN}.`;
                    // Ar toks el. paštas jau yra, tikrina serveris ir parodo klaidą prie šio lauko
                    return true;
                  },
                })}
              />
            )}
          </Field>

          <Field label="Telefonas" htmlFor="phone" required error={errors.phone?.message} hint="Tarptautiniu formatu: +370 ir 8 skaitmenys, pvz., +37061234567">
            {(a11y) => (
              <input
                {...a11y}
                className="input mono"
                type="tel"
                autoComplete="off"
                {...register('phone', {
                  validate: (v) => v.trim() !== '' ? PHONE.test(v.replaceAll(' ', '')) || 'Telefonas: +370 ir 8 skaitmenys.' : 'Įveskite telefoną.',
                })}
              />
            )}
          </Field>

          <div className="form-grid">
            <Field label="Pareigos" htmlFor="position" required error={errors.position?.message}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  autoComplete="off"
                  {...register('position', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 60) || 'Pareigos – nuo 2 iki 60 ženklų.' })}
                />
              )}
            </Field>
            <Field label="Skyrius" htmlFor="department" required error={errors.department?.message}>
              {(a11y) => (
                <>
                  {/* datalist – naršyklė pasiūlo esamus skyrius, bet leidžia įrašyti ir naują */}
                  <input
                    {...a11y}
                    className="input"
                    list="department-options"
                    autoComplete="off"
                    {...register('department', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 60) || 'Skyrius – nuo 2 iki 60 ženklų.' })}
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
            hint={employee ? 'Banko sąskaita kompensacijoms. Keitimas įrašomas į audito žurnalą.' : 'Banko sąskaita kompensacijoms: LT ir 18 skaitmenų'}
          >
            {(a11y) => (
              <input
                {...a11y}
                className="input upper mono"
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="characters" /* iPhone: didžiosios raidės be Shift */
                autoCorrect="off"
                {...register('iban', {
                  // Tarpai ignoruojami: žmonės IBAN rašo grupėmis po 4 (LT83 8139 …)
                  // Kontroliniai skaitmenys – klaida pastebima čia, ne kai bankas atmes pavedimą
                  validate: (v) => {
                    const iban = v.replaceAll(' ', '').toUpperCase();
                    if (v.trim() === '') return 'Įveskite IBAN.';
                    if (!IBAN.test(iban)) return 'IBAN: LT ir 18 skaitmenų.';
                    return hasValidIbanChecksum(iban) || 'IBAN neteisingas: nesutampa kontroliniai skaitmenys. Patikrinkite, ar gerai perrašėte.';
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
                  validate: (v) => (v === '' ? 'Įveskite įdarbinimo datą (yyyy-mm-dd).' : v <= today || 'Įdarbinimo data negali būti ateityje.'),
                }}
                render={({ field }) => <DateField label="Įdarbintas" required value={field.value} onChange={field.onChange} max={today} invalid={errors.hireDate !== undefined} />}
              />
              {errors.hireDate && (
                <p className="field-error" role="alert">
                  {errors.hireDate.message}
                </p>
              )}
            </div>

            <Field label="Vadovas" htmlFor="managerId" error={errors.managerId?.message} hint="Tvirtina šio darbuotojo išlaidas. Trūksta žmogaus? Vadovo teisė suteikiama puslapyje „Paskyros“.">
              {(a11y) => (
                <select {...a11y} className="input" {...register('managerId')}>
                  <option value="">Be vadovo</option>
                  {managerOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.firstName} {m.lastName} – {m.position}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          {/* R16: neaktyvus darbuotojas negali prisijungti ir pateikti išlaidų */}
          <label className="checkbox">
            <input
              type="checkbox"
              {...register('isActive', {
                validate: (active) =>
                  active ||
                  (activeSubordinates === 0 && activeProjects === 0) ||
                  `Deaktyvuoti negalima: darbuotojas yra vadovas (aktyvių pavaldinių: ${activeSubordinates}, projektų: ${activeProjects}). Pirmiausia priskirkite kitą vadovą.`,
              })}
            />{' '}
            Aktyvus (gali prisijungti ir pateikti išlaidas)
          </label>
          {errors.isActive && (
            <p className="field-error" role="alert">
              {errors.isActive.message}
            </p>
          )}

          <div className="form-actions">
            <Link to={backTo} className="btn btn-quiet">
              Atšaukti
            </Link>
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              {save.isPending ? 'Saugoma…' : 'Išsaugoti'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
