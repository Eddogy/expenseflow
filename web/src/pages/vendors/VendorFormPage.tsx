import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { vendorQuery, vendorsQuery } from '../../api/queries.ts';
import type { Vendor, VendorRequest } from '../../api/types.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { categoryLabels } from '../../lib/labels.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { COMPANY_CODE, EU_VAT_CODE, FOREIGN_COMPANY_CODE, isLithuanianVat, VAT_CODE } from '../../lib/patterns.ts';
import type { ExpenseCategory } from '../../api/types.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// ============================================================================
// VendorFormPage.tsx – „Naujas pardavėjas“ (/vendors/new) ir „Pardavėjo taisymas“ (/vendors/:id/edit), P13, UC8.
// Ta pati forma abiem atvejams: taisant laukai užpildomi esamomis reikšmėmis. Patikra – React Hook Form su reguliariosiomis
// išraiškomis iš lib/patterns.ts (tos pačios bus serveryje). Šalis nustatoma pagal PVM kodo pradžią: „LT“ – lietuviškos
// taisyklės (PVM kodas LT + 9 arba 12 skaitmenų, įmonės kodas 9 skaitmenys), kitos ES šalys – bendras ES formatas
// (pvz., Bolt – EE102345619). Duomenys siunčiami į serverį (POST / PUT /api/v1/vendors); serverio klaidos rodomos prie lauko.
// ============================================================================

// Kategorijų pasirinkimai: pavadinimai iš labels.ts, kad visur būtų vienodi
const categoryOptions = Object.entries(categoryLabels) as [ExpenseCategory, string][];

export function VendorFormPage() {
  // Du adresai: /vendors/new (id nėra) ir /vendors/:id/edit (id yra). Neteisingas ar neegzistuojantis id – „nerasta“,
  // o ne tuščia naujo pardavėjo forma (kitaip žmogus manytų taisąs, o iš tikrųjų kurtų naują).
  const { id: idParam } = useParams();
  const isEdit = idParam !== undefined;
  const id = isEdit ? parseId(idParam) : null;
  // Taisant pardavėją pirmiausia atsisiunčiame jo dabartinius duomenis (enabled: naujam ir neteisingam id – ne)
  const query = useQuery({ ...vendorQuery(id ?? 0), enabled: id !== null });
  if (isEdit && id === null) return <NotFoundPage />;
  if (isEdit && query.isPending) return <Loading />;
  if (isEdit && query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  const vendor = isEdit ? query.data : undefined;
  // key – kitam pardavėjui forma sukuriama iš naujo (su jo reikšmėmis), o ne paliekamos ankstesnio
  return <VendorForm key={vendor?.id ?? 'new'} vendor={vendor} />;
}

// Formos laukai, kuriems serveris gali grąžinti klaidą (rodoma prie lauko)
const fieldNames = ['name', 'vatCode', 'companyCode', 'city', 'category'] as const;

function VendorForm({ vendor }: { vendor: Vendor | undefined }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Klaidos, kurių negalima priskirti vienam laukui (pvz., „toks PVM kodas jau yra“), rodomos virš formos
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Klaidos rodomos tik paspaudus mygtuką (onSubmit), o ne vos išėjus iš lauko – kaip daugumoje svetainių;
  // po pirmo bandymo lauko klaida dingsta iš karto, kai jis pataisomas (reValidateMode: 'onChange').
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<VendorRequest>({
    defaultValues: vendor
      ? { name: vendor.name, vatCode: vendor.vatCode, companyCode: vendor.companyCode, city: vendor.city, category: vendor.category, isActive: vendor.isActive }
      : { name: '', vatCode: '', companyCode: '', city: '', category: 'Kita', isActive: true },
    // Klaida rodoma išėjus iš lauko, o vėliau tikrinama rašant – kad žmogus nebūtų „baramas“ nuo pirmos raidės
    mode: 'onSubmit', reValidateMode: 'onChange',
  });

  // Ar pardavėjas lietuviškas – pagal įvestą PVM kodą; nuo to priklauso įmonės kodo užuomina. useWatch „klausosi“ vieno
  // lauko ir perpiešia formą, kai jis pasikeičia (watch() daro tą patį, bet nesuderinamas su React optimizavimu)
  // Kol PVM kodas neįvestas, laikome pardavėją lietuvišku – tokių dauguma
  const vatInput = useWatch({ control, name: 'vatCode' });
  const lithuanian = vatInput.trim() === '' || isLithuanianVat(vatInput);
  const backTo = vendor ? `/vendors/${vendor.id}` : '/vendors';

  // useMutation – siunčia duomenis serveriui: sukūrimas (POST) arba pakeitimas (PUT)
  const save = useMutation({
    mutationFn: (body: VendorRequest) =>
      vendor
        ? unwrap(api.PUT('/api/v1/vendors/{id}', { params: { path: { id: vendor.id } }, body }))
        : unwrap(api.POST('/api/v1/vendors', { body })),
    onSuccess: async (saved) => {
      // Sąrašas ir peržiūra pažymimi pasenusiais, todėl atsisiunčia naujus duomenis (invalidavimas)
      await Promise.all([queryClient.invalidateQueries({ queryKey: vendorsQuery().queryKey }), queryClient.invalidateQueries({ queryKey: ['vendor'] })]);
      void navigate(`/vendors/${saved.id}`, { state: { flash: vendor ? 'Pakeitimai išsaugoti.' : 'Pardavėjas sukurtas.' } });
    },
    onError: (error) => {
      // Serverio laukų klaidos – prie laukų; likusios – virš formos
      setFormErrors(error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : []);
      if (!(error instanceof ApiError) || Object.keys(error.fieldErrors).length === 0) setFormErrors([errorMessage(error)]);
      scrollToFirstError(); // nuslenkame prie klaidos, kad naudotojas ją pamatytų
    },
  });

  const submit: SubmitHandler<VendorRequest> = (values) => {
    // Tvarkingos reikšmės: be tarpų kraštuose, kodai didžiosiomis (lt100… → LT100…)
    setFormErrors([]);
    save.mutate({
      ...values,
      name: values.name.trim(),
      city: values.city.trim(),
      vatCode: values.vatCode.trim().toUpperCase(),
      companyCode: values.companyCode.trim().toUpperCase(),
    });
  };

  return (
    <>
      <Link to={backTo} className="back-link">
        <span aria-hidden="true">←</span> {vendor ? vendor.name : 'Visi pardavėjai'}
      </Link>
      <PageHeader title={vendor ? 'Pardavėjo taisymas' : 'Naujas pardavėjas'} subtitle="Laukai, pažymėti *, privalomi." />

      {/* Forma – ne atskira kortelė, o pats puslapis (form-page); siaura, nes laukų nedaug */}
      <section className="form-page narrow">
        {/* noValidate – išjungia naršyklės angliškus „burbulus“: klaidas rodome patys, lietuviškai, prie lauko (NF8) */}
        <form noValidate onSubmit={handleSubmit(submit)}>
          {formErrors.length > 0 && (
            <Notice kind="danger" title="Nepavyko išsaugoti">
              {formErrors.join(' ')}
            </Notice>
          )}
          <Field label="Pavadinimas" htmlFor="name" required error={errors.name?.message}>
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                autoComplete="organization"
                {...register('name', {
                  validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || 'Pavadinimas – nuo 2 iki 100 ženklų.',
                })}
              />
            )}
          </Field>

          <Field
            label="PVM mokėtojo kodas"
            htmlFor="vatCode"
            required
            error={errors.vatCode?.message}
            hint="Lietuvos įmonei – LT ir 9 arba 12 skaitmenų (LT100001234); užsienio – šalies raidės ir kodas (EE102345619)"
          >
            {(a11y) => (
              <input
                {...a11y}
                className="input upper mono"
                autoComplete="off"
                spellCheck={false}
                {...register('vatCode', {
                  validate: (v) => {
                    const code = v.trim().toUpperCase();
                    if (code === '') return 'Įveskite PVM mokėtojo kodą.';
                    if (isLithuanianVat(code) && !VAT_CODE.test(code)) return 'PVM kodas: LT ir 9 arba 12 skaitmenų.';
                    if (!isLithuanianVat(code) && !EU_VAT_CODE.test(code)) return 'PVM kodas: dvi šalies raidės ir 2–12 raidžių ar skaitmenų.';
                    // Ar toks PVM kodas jau yra, tikrina serveris (409) ir parodo pranešimą virš formos
                    return true;
                  },
                })}
              />
            )}
          </Field>

          <Field
            label="Įmonės kodas"
            htmlFor="companyCode"
            required
            error={errors.companyCode?.message}
            hint={lithuanian ? '9 skaitmenys' : 'Užsienio įmonės registro kodas (raidės, skaitmenys, „-“)'}
          >
            {(a11y) => (
              <input
                {...a11y}
                className="input mono"
                inputMode={lithuanian ? 'numeric' : 'text'}
                autoComplete="off"
                {...register('companyCode', {
                  // Taisyklė priklauso nuo šalies (pagal PVM kodą), todėl tikrinama funkcija, o ne vienas šablonas
                  validate: (v, all) => {
                    const code = v.trim().toUpperCase();
                    if (code === '') return 'Įveskite įmonės kodą.';
                    if (all.vatCode.trim() === '' || isLithuanianVat(all.vatCode)) return COMPANY_CODE.test(code) || 'Įmonės kodas – 9 skaitmenys.';
                    return FOREIGN_COMPANY_CODE.test(code) || 'Įmonės kodas – 2–20 raidžių, skaitmenų ar „-“.';
                  },
                  // Pakeitus PVM kodą (šalį), įmonės kodas patikrinamas iš naujo
                  deps: ['vatCode'],
                })}
              />
            )}
          </Field>

          <Field label="Miestas" htmlFor="city" required error={errors.city?.message}>
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                autoComplete="address-level2"
                {...register('city', {
                  validate: (v) => (v.trim().length >= 2 && v.trim().length <= 50) || 'Miestas – nuo 2 iki 50 ženklų.',
                })}
              />
            )}
          </Field>

          <Field label="Kategorija" htmlFor="category" required hint="Siūloma išlaidos kategorija, kai pasirenkamas šis pardavėjas">
            {(a11y) => (
              <select {...a11y} className="input" {...register('category')}>
                {categoryOptions.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {/* R16: neaktyvus pardavėjas lieka senose išlaidose, bet naujose nebesiūlomas */}
          <label className="checkbox">
            <input type="checkbox" {...register('isActive')} /> Aktyvus (siūlomas naujose išlaidose)
          </label>

          <div className="form-actions">
            {/* „Atšaukti“ – aiškus adresas, ne navigate(-1): atidarius formą tiesiogiai „atgal“ nebūtų kur grįžti (NF7) */}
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
