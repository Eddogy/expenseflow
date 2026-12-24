import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { projectManagersQuery, projectQuery } from '../../api/queries.ts';
import type { ManagerOption, Project, ProjectRequest } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Field } from '../../components/Field.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ProjectPreview } from '../../features/catalog/Previews.tsx';
import { amountToInput, parseAmount } from '../../lib/format.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { PROJECT_CODE } from '../../lib/patterns.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// A new project and correcting one. The code is PRJ-year-number, the budget €0–1,000,000,
// and the end is not before the start.

const MAX_BUDGET = 1_000_000; // the same as on the server: [Range(0, 1000000)]

// The fields are texts and become numbers only when saving
interface ProjectFormValues {
  code: string;
  name: string;
  clientName: string;
  budget: string;
  startDate: string;
  endDate: string; // "" – no end date
  managerId: string;
  isActive: boolean;
}

export function ProjectFormPage() {
  // An id that does not exist is "not found" and not an empty new form
  const { id: idParam } = useParams();
  const isEdit = idParam !== undefined;
  const id = isEdit ? parseId(idParam) : null;
  const query = useQuery({ ...projectQuery(id ?? 0), enabled: id !== null });
  // A short list of managers: the accountant does not see the full list of employees with IBANs
  const managersResult = useQuery(projectManagersQuery());
  if (isEdit && id === null) return <NotFoundPage />;
  if (isEdit && query.isPending) return <Loading />;
  if (isEdit && query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (managersResult.isPending) return <Loading />;
  if (managersResult.isError) return <ErrorNotice error={managersResult.error} onRetry={() => void managersResult.refetch()} />;
  const project = isEdit ? query.data : undefined;
  return <ProjectForm key={project?.id ?? 'new'} project={project} managerOptions={managersResult.data} />;
}

const fieldNames = ['code', 'name', 'clientName', 'startDate', 'endDate', 'managerId'] as const;

function ProjectForm({ project, managerOptions }: { project: Project | undefined; managerOptions: readonly ManagerOption[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // The person responsible is an active manager; when correcting, the current one stays even if inactive
  const managers = useMemo(() => managerOptions.filter((m) => m.isActive || m.id === project?.managerId), [managerOptions, project?.managerId]);

  // Errors appear after clicking the button, and later as soon as the field is corrected
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<ProjectFormValues>({
    defaultValues: project
      ? {
          code: project.code,
          name: project.name,
          clientName: project.clientName,
          budget: project.budgetLimit === 0 ? '' : amountToInput(project.budgetLimit),
          startDate: project.startDate,
          endDate: project.endDate ?? '',
          managerId: String(project.managerId),
          isActive: project.isActive,
        }
      : { code: '', name: '', clientName: '', budget: '', startDate: '', endDate: '', managerId: '', isActive: true },
    mode: 'onSubmit', reValidateMode: 'onChange',
  });

  // For the preview; in the calendar of the end date, the days before the start are not available
  const [code, name, clientName, budget, startDate, endDate] = useWatch({ control, name: ['code', 'name', 'clientName', 'budget', 'startDate', 'endDate'] });
  const backTo = project ? `/projects/${project.id}` : '/projects';

  const save = useMutation({
    mutationFn: (body: ProjectRequest) =>
      project
        ? unwrap(api.PUT('/api/v1/projects/{id}', { params: { path: { id: project.id } }, body }))
        : unwrap(api.POST('/api/v1/projects', { body })),
    onSuccess: async (saved) => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['projects'] }), queryClient.invalidateQueries({ queryKey: ['project'] })]);
      void navigate(`/projects/${saved.id}`, { state: { flash: project ? t('Changes saved.') : t('Project created.') } });
    },
    onError: (error) => {
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // scroll to the error, so that the user sees it
    },
  });

  const submit: SubmitHandler<ProjectFormValues> = (values) => {
    setFormErrors([]);
    save.mutate({
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      clientName: values.clientName.trim(),
      budgetLimit: parseAmount(values.budget) ?? 0, // empty: no limit, the server keeps it as zero
      startDate: values.startDate,
      endDate: values.endDate === '' ? null : values.endDate,
      isActive: values.isActive,
      managerId: Number(values.managerId),
    });
  };

  return (
    <>
      <BackLink to={backTo}>{project ? project.code : t('All projects')}</BackLink>
      <PageHeader title={project ? t('Edit project') : t('New project')} subtitle={t('Fields marked * are required.')} />

      <div className="form-cols">
        <section className="form-page">
          {/* noValidate: our own errors next to the field */}
          <form noValidate onSubmit={handleSubmit(submit)}>
            {formErrors.length > 0 && (
              <Notice kind="danger" title={t('Could not save')}>
                {formErrors.join(' ')}
              </Notice>
            )}
            <Field label={t('Code')} htmlFor="code" required error={errors.code?.message} hint={t('PRJ, the year and a three-digit number, e.g. PRJ-2026-031')}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input upper mono"
                  autoComplete="off"
                  spellCheck={false}
                  {...register('code', {
                    validate: (v) => {
                      const code = v.trim().toUpperCase();
                      if (code === '') return t('Enter the project code.');
                      if (!PROJECT_CODE.test(code)) return t('The code must look like PRJ-2026-031.');
                      // The server checks for a duplicate
                      return true;
                    },
                  })}
                />
              )}
            </Field>

            <Field label={t('Name')} htmlFor="name" required error={errors.name?.message}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  {...register('name', {
                    validate: (v) => (v.trim().length >= 2 && v.trim().length <= 120) || t('The name must be 2 to 120 characters long.'),
                  })}
                />
              )}
            </Field>

            <Field label={t('Client')} htmlFor="clientName" required error={errors.clientName?.message}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  autoComplete="organization"
                  {...register('clientName', {
                    validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || t('The client must be 2 to 100 characters long.'),
                  })}
                />
              )}
            </Field>

            <Field label={t('Budget, €')} htmlFor="budget" error={errors.budget?.message} hint={t('E.g. 12000 or 3500.50. Leave it empty if there is no limit.')}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('budget', {
                    validate: (v) => {
                      if (v.trim() === '') return true;
                      const amount = parseAmount(v);
                      if (amount === null) return t('Enter an amount in euros with up to 2 decimals.');
                      return amount <= MAX_BUDGET || t('The budget cannot be more than €1,000,000.');
                    },
                  })}
                />
              )}
            </Field>

            <div className="form-grid">
              <div className="field">
                <Controller
                  name="startDate"
                  control={control}
                  rules={{ validate: (v) => v !== '' || t('Enter the start date (yyyy-mm-dd).') }}
                  render={({ field }) => <DateField label={t('Start')} required value={field.value} onChange={field.onChange} invalid={errors.startDate !== undefined} />}
                />
                {errors.startDate && (
                  <p className="field-error" role="alert">
                    {errors.startDate.message}
                  </p>
                )}
              </div>
              <div className="field">
                <Controller
                  name="endDate"
                  control={control}
                  rules={{
                    // The end date is optional, but not before the start
                    validate: (v, values) => v === '' || values.startDate === '' || v >= values.startDate || t('The end cannot be before the start.'),
                    deps: ['startDate'],
                  }}
                  render={({ field }) => <DateField label={t('End')} value={field.value} onChange={field.onChange} min={startDate} invalid={errors.endDate !== undefined} />}
                />
                {errors.endDate ? (
                  <p className="field-error" role="alert">
                    {errors.endDate.message}
                  </p>
                ) : (
                  <p className="field-hint">{t('Leave empty if the project has no end date')}</p>
                )}
              </div>
            </div>

            <Field label={t('Project manager')} htmlFor="managerId" required error={errors.managerId?.message} hint={t('The manager responsible for the project and its budget')}>
              {(a11y) => (
                <select {...a11y} className="input" {...register('managerId', { required: t('Choose the project manager.') })}>
                  <option value="">{t('Choose…')}</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} – {m.position}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            {/* An inactive project stays in old expenses but is not offered in new ones */}
            <label className="checkbox">
              <input type="checkbox" {...register('isActive')} /> {t('Active (offered for new expenses)')}
            </label>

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
        <ProjectPreview code={code} name={name} client={clientName} budget={budget} startDate={startDate} endDate={endDate} />
      </div>
    </>
  );
}
