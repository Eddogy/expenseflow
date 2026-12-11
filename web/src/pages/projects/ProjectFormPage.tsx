import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { projectManagersQuery, projectQuery } from '../../api/queries.ts';
import type { ManagerOption, Project, ProjectRequest } from '../../api/types.ts';
import { DateField } from '../../components/DateField.tsx';
import { Field } from '../../components/Field.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { amountToInput, parseAmount } from '../../lib/format.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { PROJECT_CODE } from '../../lib/patterns.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// ============================================================================
// ProjectFormPage.tsx – „Naujas projektas“ (/projects/new) ir „Projekto taisymas“ (/projects/:id/edit), P14, UC8.
// Ta pati forma abiem atvejams (kaip pardavėjo). Kodas tikrinamas regex PRJ-metai-numeris, biudžetas – 0…1 000 000 €,
// pabaigos data – ne ankstesnė už pradžios. Duomenys siunčiami į serverį (POST / PUT /api/v1/projects); serverio klaidos rodomos prie lauko.
// ============================================================================

const MAX_BUDGET = 1_000_000; // tas pats kaip serveryje: [Range(0, 1000000)]

// Formos laukai – tekstai (kaip žmogus juos mato); į skaičius jie paverčiami tik išsaugant
interface ProjectFormValues {
  code: string;
  name: string;
  clientName: string;
  budget: string;
  startDate: string;
  endDate: string; // „“ – neterminuotas
  managerId: string;
  isActive: boolean;
}

export function ProjectFormPage() {
  // Du adresai: /projects/new (id nėra) ir /projects/:id/edit. Neegzistuojantis id – „nerasta“, o ne tuščia nauja forma.
  const { id: idParam } = useParams();
  const isEdit = idParam !== undefined;
  const id = isEdit ? parseId(idParam) : null;
  // Taisant projektą pirmiausia atsisiunčiame jo dabartinius duomenis (naujam ir neteisingam id – ne)
  const query = useQuery({ ...projectQuery(id ?? 0), enabled: id !== null });
  // Atsakingo vadovo pasirinkimui – trumpas vadovų sąrašas (buhalteris pilno darbuotojų sąrašo su IBAN matyti negali)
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

// Formos laukai, kuriems serveris gali grąžinti klaidą (rodoma prie lauko)
const fieldNames = ['code', 'name', 'clientName', 'startDate', 'endDate', 'managerId'] as const;

function ProjectForm({ project, managerOptions }: { project: Project | undefined; managerOptions: readonly ManagerOption[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Klaidos, kurių negalima priskirti vienam laukui, rodomos virš formos
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Atsakingu gali būti aktyvus vadovas (serveris jau atrinko tuos, kurie turi pavaldinių); taisant paliekamas ir dabartinis, net jei jau neaktyvus
  const managers = useMemo(() => managerOptions.filter((m) => m.isActive || m.id === project?.managerId), [managerOptions, project?.managerId]);

  // Klaidos rodomos tik paspaudus mygtuką (onSubmit), o ne vos išėjus iš lauko – kaip daugumoje svetainių;
  // po pirmo bandymo lauko klaida dingsta iš karto, kai jis pataisomas (reValidateMode: 'onChange').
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
          budget: amountToInput(project.budgetLimit),
          startDate: project.startDate,
          endDate: project.endDate ?? '',
          managerId: String(project.managerId),
          isActive: project.isActive,
        }
      : { code: '', name: '', clientName: '', budget: '', startDate: '', endDate: '', managerId: '', isActive: true },
    mode: 'onSubmit', reValidateMode: 'onChange',
  });

  // Pradžios data reikalinga pabaigos laukui: ankstesnės dienos kalendoriuje išjungiamos
  const startDate = useWatch({ control, name: 'startDate' });
  const backTo = project ? `/projects/${project.id}` : '/projects';

  // useMutation – siunčia duomenis serveriui: sukūrimas (POST) arba pakeitimas (PUT)
  const save = useMutation({
    mutationFn: (body: ProjectRequest) =>
      project
        ? unwrap(api.PUT('/api/v1/projects/{id}', { params: { path: { id: project.id } }, body }))
        : unwrap(api.POST('/api/v1/projects', { body })),
    onSuccess: async (saved) => {
      // Sąrašas ir peržiūra pažymimi pasenusiais, todėl atsisiunčia naujus duomenis
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['projects'] }), queryClient.invalidateQueries({ queryKey: ['project'] })]);
      void navigate(`/projects/${saved.id}`, { state: { flash: project ? 'Pakeitimai išsaugoti.' : 'Projektas sukurtas.' } });
    },
    onError: (error) => {
      // Serverio laukų klaidos – prie laukų; likusios – virš formos
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // nuslenkame prie klaidos, kad naudotojas ją pamatytų
    },
  });

  const submit: SubmitHandler<ProjectFormValues> = (values) => {
    setFormErrors([]);
    save.mutate({
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      clientName: values.clientName.trim(),
      budgetLimit: parseAmount(values.budget) ?? 0, // patikra jau praėjo, todėl 0 čia nepasitaikys
      startDate: values.startDate,
      endDate: values.endDate === '' ? null : values.endDate,
      isActive: values.isActive,
      managerId: Number(values.managerId),
    });
  };

  return (
    <>
      <Link to={backTo} className="back-link">
        <span aria-hidden="true">←</span> {project ? project.code : 'Visi projektai'}
      </Link>
      <PageHeader title={project ? 'Projekto taisymas' : 'Naujas projektas'} subtitle="Laukai, pažymėti *, privalomi." />

      {/* Forma – ne atskira kortelė, o pats puslapis (form-page); siaura, nes laukų nedaug */}
      <section className="form-page narrow">
        {/* noValidate – klaidas rodome patys, lietuviškai, prie lauko (NF8) */}
        <form noValidate onSubmit={handleSubmit(submit)}>
          {formErrors.length > 0 && (
            <Notice kind="danger" title="Nepavyko išsaugoti">
              {formErrors.join(' ')}
            </Notice>
          )}
          <Field label="Kodas" htmlFor="code" required error={errors.code?.message} hint="PRJ, metai ir trijų skaitmenų numeris, pvz., PRJ-2026-031">
            {(a11y) => (
              <input
                {...a11y}
                className="input upper mono"
                autoComplete="off"
                spellCheck={false}
                {...register('code', {
                  validate: (v) => {
                    const code = v.trim().toUpperCase();
                    if (code === '') return 'Įveskite projekto kodą.';
                    if (!PROJECT_CODE.test(code)) return 'Kodas turi atrodyti taip: PRJ-2026-031.';
                    // Ar toks kodas jau yra, tikrina serveris ir parodo klaidą prie šio lauko
                    return true;
                  },
                })}
              />
            )}
          </Field>

          <Field label="Pavadinimas" htmlFor="name" required error={errors.name?.message}>
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                {...register('name', {
                  validate: (v) => (v.trim().length >= 2 && v.trim().length <= 120) || 'Pavadinimas – nuo 2 iki 120 ženklų.',
                })}
              />
            )}
          </Field>

          <Field label="Klientas" htmlFor="clientName" required error={errors.clientName?.message}>
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                autoComplete="organization"
                {...register('clientName', {
                  validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || 'Klientas – nuo 2 iki 100 ženklų.',
                })}
              />
            )}
          </Field>

          <Field label="Biudžetas, €" htmlFor="budget" required error={errors.budget?.message} hint="Su kableliu arba tašku, pvz., 12000 arba 3500,50">
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                inputMode="decimal"
                autoComplete="off"
                {...register('budget', {
                  validate: (v) => {
                    const amount = parseAmount(v);
                    if (amount === null) return 'Įveskite sumą eurais, ne daugiau kaip 2 skaitmenys po kablelio.';
                    return amount <= MAX_BUDGET || 'Biudžetas negali viršyti 1 000 000 €.';
                  },
                })}
              />
            )}
          </Field>

          <div className="form-grid">
            {/* Datos – mūsų kalendorius (DateField), todėl valdomas per Controller: jis nėra paprastas <input> */}
            <div className="field">
              <Controller
                name="startDate"
                control={control}
                rules={{ validate: (v) => v !== '' || 'Įveskite pradžios datą (yyyy-mm-dd).' }}
                render={({ field }) => <DateField label="Pradžia" required value={field.value} onChange={field.onChange} invalid={errors.startDate !== undefined} />}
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
                  // Pabaiga neprivaloma (neterminuotas projektas), bet jei yra – ne ankstesnė už pradžią
                  validate: (v, values) => v === '' || values.startDate === '' || v >= values.startDate || 'Pabaiga negali būti ankstesnė už pradžią.',
                  deps: ['startDate'],
                }}
                render={({ field }) => <DateField label="Pabaiga" value={field.value} onChange={field.onChange} min={startDate} invalid={errors.endDate !== undefined} />}
              />
              {errors.endDate ? (
                <p className="field-error" role="alert">
                  {errors.endDate.message}
                </p>
              ) : (
                <p className="field-hint">Palikite tuščią, jei projektas neterminuotas</p>
              )}
            </div>
          </div>

          <Field label="Atsakingas vadovas" htmlFor="managerId" required error={errors.managerId?.message} hint="Vadovas, atsakingas už projektą ir jo biudžetą">
            {(a11y) => (
              <select {...a11y} className="input" {...register('managerId', { required: 'Pasirinkite atsakingą vadovą.' })}>
                <option value="">Pasirinkite…</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} – {m.position}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {/* R16: neaktyvus projektas lieka senose išlaidose, bet naujose nebesiūlomas */}
          <label className="checkbox">
            <input type="checkbox" {...register('isActive')} /> Aktyvus (siūlomas naujose išlaidose)
          </label>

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
