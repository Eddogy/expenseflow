import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link } from 'react-router';
import { myExpensesQuery } from '../../api/queries.ts';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { validateExpenseDate } from '../../lib/dates.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { formatMoney, parseAmount } from '../../lib/format.ts';
import { categoryLabels, documentTypeLabels } from '../../lib/labels.ts';
import { RECEIPT_NUMBER } from '../../lib/patterns.ts';
import { cashReceiptLimit, defaultVatRate, invoiceRecommended, maxVat, VAT_RATES, vatFromGross } from '../../lib/vat.ts';
import type { ExpenseCategory } from '../../api/types.ts';
import { toExpenseRequest, type ExpenseFormValues, type ExpenseRequest } from './expenseFormValues.ts';

// ============================================================================
// ExpenseForm.tsx – išlaidos forma (P5 „Nauja išlaida“ ir P7 „Išlaidos taisymas“, UC1). Laukai priklauso vienas nuo kito,
// todėl forma „gyva“: kategorija → numatytasis PVM tarifas (R13), suma ir tarifas → apskaičiuotas PVM, reprezentacija →
// atsiranda laukas „Dalyviai ir tikslas“ (R15), kasos kvitas virš ribos → įspėjimas (R14). Patikros – tos pačios, kurias
// vėliau kartos serveris; svetainėje jos tik tam, kad žmogus klaidą pamatytų iškart, o ne po siuntimo.
// ============================================================================

const categoryOptions = Object.entries(categoryLabels) as [ExpenseCategory, string][];
const documentOptions = Object.entries(documentTypeLabels);

// Laukai, kuriems serveris gali grąžinti klaidą (rodoma prie lauko)
const fieldNames = ['expenseDate', 'vendorId', 'projectId', 'category', 'amount', 'vatRate', 'vatAmount', 'documentType', 'description', 'participants', 'receiptNumber'] as const;

/** Pardavėjas ir projektas, iš kurių renkamasi: tik tai, ko reikia pasirinkimui ir datos patikrai. */
export interface FormVendor {
  id: number;
  name: string;
  category: ExpenseCategory;
}

export interface FormProject {
  id: number;
  code: string;
  name: string;
  startDate: string;
  endDate: string | null;
}

interface ExpenseFormProps {
  defaultValues: ExpenseFormValues;
  /** Pardavėjai ir projektai, iš kurių renkamasi (aktyvūs; taisant – ir dabartinis, net jei jau neaktyvus, R16). */
  vendors: readonly FormVendor[];
  projects: readonly FormProject[];
  /** „Šiandien“ Lietuvos laiku ir įdarbinimo data – datos patikrai (R8). */
  today: string;
  hireDate: string;
  /** Taisant – pradinė data: nepakeistai datai 90 dienų riba netaikoma (R1). Naujai išlaidai – null. */
  originalDate: string | null;
  submitLabel: string;
  cancelTo: string;
  /** Siunčia užklausą. Jei serveris atmeta (ApiError), forma parodo klaidas prie laukų arba virš formos. */
  onSubmit: (request: ExpenseRequest) => void | Promise<unknown>;
  /** Papildomas tekstas virš mygtukų (pvz., kad pataisyta išlaida vėl keliaus vadovui). */
  note?: ReactNode;
  /** Taisomos išlaidos numeris – dublikatų paieškoje ji pati neskaičiuojama (R5b). Naujai – nėra. */
  expenseId?: number;
}

export function ExpenseForm({ defaultValues, vendors, projects, today, hireDate, originalDate, submitLabel, cancelTo, onSubmit, note, expenseId }: ExpenseFormProps) {
  // Klaidos rodomos tik paspaudus mygtuką (onSubmit), o ne vos išėjus iš lauko – kaip daugumoje svetainių;
  // po pirmo bandymo lauko klaida dingsta iš karto, kai jis pataisomas (reValidateMode: 'onChange').
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({ defaultValues, mode: 'onSubmit', reValidateMode: 'onChange' });

  // useWatch – „klausomės“ keturių laukų: nuo jų priklauso PVM užuomina, dalyvių laukas ir R14 įspėjimas
  const [category, amountText, vatRate, documentType] = useWatch({ control, name: ['category', 'amount', 'vatRate', 'documentType'] });

  // Dublikato įspėjimas JAU PILDANT (kaip Expensify), o ne tik paspaudus „Pateikti“: tarp SAVO išlaidų ieškome tokios
  // pačios – tas pats pardavėjas ir data, o sutampa suma arba dokumento Nr. (R5b). Tokios serveris vis tiek nepriims;
  // čia tik anksčiau pasakome ir parodome, kuri tai išlaida. Sąrašas jau atsisiųstas („Mano išlaidos“), naujų užklausų nėra.
  const mine = useQuery(myExpensesQuery()).data?.items;
  const [dupVendor, dupDate, dupNumber] = useWatch({ control, name: ['vendorId', 'expenseDate', 'receiptNumber'] });
  const dupCents = parseAmount(amountText);
  const duplicate = mine?.find(
    (e) =>
      e.id !== expenseId &&
      String(e.vendorId) === dupVendor &&
      e.expenseDate === dupDate &&
      ((dupCents !== null && Math.round(e.amount * 100) === Math.round(dupCents * 100)) ||
        (dupNumber.trim() !== '' && e.receiptNumber.toUpperCase() === dupNumber.trim().toUpperCase())),
  );
  const amount = parseAmount(amountText);
  const computedVat = amount === null ? null : vatFromGross(amount, Number(vatRate));
  const showInvoiceWarning = amount !== null && category !== '' && invoiceRecommended(documentType, category, amount);

  // R13: ranka įvestas PVM tinka tik tai sumai ir tarifui. Pakeitus kurį nors – išvalomas, kad neliktų senas, jau neteisingas
  function resetManualVat() {
    if (getValues('vatAmount') !== '') setValue('vatAmount', '', { shouldValidate: true });
  }

  // R13: pasirinkus kategoriją, tarifas nustatomas numatytasis (apgyvendinimui – 12 %); žmogus gali jį pakeisti
  function applyCategoryDefaults(value: string) {
    if (value === '') return;
    const rate = String(defaultVatRate(value as ExpenseCategory));
    if (rate !== getValues('vatRate')) {
      setValue('vatRate', rate);
      resetManualVat();
    }
  }

  // Klaidos, kurių negalima priskirti vienam laukui (pvz., dublikatas, R5b), rodomos virš formos
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // async: forma laukia serverio atsakymo; tuo metu mygtukas išjungtas (isSubmitting), kad dvigubas paspaudimas nesukurtų dviejų išlaidų
  const submit: SubmitHandler<ExpenseFormValues> = async (values) => {
    setFormErrors([]);
    try {
      await onSubmit(toExpenseRequest(values));
    } catch (error) {
      // Serverio laukų klaidos – prie laukų; likusios – virš formos
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // nuslenkame prie klaidos, kad naudotojas ją pamatytų
    }
  };

  return (
    // Forma – ne atskira kortelė, o pats puslapis (form-page): laukai suskirstyti į tris grupes su trumpu paaiškinimu.
    // Kompiuteryje grupės pavadinimas kairėje, laukai dešinėje po du – visa forma beveik telpa į ekraną.
    <section className="form-page">
      {/* noValidate – naršyklės angliškų „burbulų“ nėra: klaidos rodomos lietuviškai prie lauko (NF8) */}
      {/* Antras handleSubmit argumentas – kai laukų klaidų yra: datos laukas (Controller) neturi nuorodos, todėl forma pati į jį
          nenuslenka, o mygtukas apačioje – klaida lieka už ekrano ir atrodo, kad „nieko neįvyko“; scrollToFirstError ją parodo */}
      <form noValidate onSubmit={handleSubmit(submit, () => scrollToFirstError())}>
        {formErrors.length > 0 && (
          <Notice kind="danger" title="Nepavyko išsaugoti">
            {formErrors.join(' ')}
          </Notice>
        )}
        {/* role="group" + aria-labelledby – skaitytuvas praneša grupės pavadinimą („Pirkinys“), kaip <fieldset> */}
        <div className="form-section" role="group" aria-labelledby="sec-purchase">
          <div className="form-section-head">
            <h2 id="sec-purchase">Pirkinys</h2>
            <p>Kada, kur ir kam išleista.</p>
          </div>
          <div className="form-grid">
            {/* Data – mūsų kalendorius (DateField), todėl valdomas per Controller: jis nėra paprastas <input> */}
            <div className="field">
              <Controller
                name="expenseDate"
                control={control}
                rules={{
                  validate: (value, values) => {
                    const result = validateExpenseDate(value, today, originalDate, hireDate);
                    if (result !== true) return result;
                    // R8: išlaida turi būti projekto laikotarpyje (kitaip projektui jos priskirti negalima)
                    const project = projects.find((p) => String(p.id) === values.projectId);
                    if (project && (value < project.startDate || (project.endDate !== null && value > project.endDate))) {
                      return `Data turi būti projekto laikotarpyje (${project.startDate} – ${project.endDate ?? '…'}).`;
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <DateField label="Data" required value={field.value} onChange={field.onChange} max={today} invalid={errors.expenseDate !== undefined} />
                )}
              />
              {errors.expenseDate && (
                <p className="field-error" role="alert">
                  {errors.expenseDate.message}
                </p>
              )}
            </div>

            {/* Pardavėjas ir projektas – laukai su paieška (Combobox): sąrašai ilgi, todėl užtenka įrašyti kelias raides.
                Valdomi per Controller, nes tai ne paprastas <select>. Klaida rodoma po lauku, kaip ir kitų. */}
            <div className="field">
              <Controller
                name="vendorId"
                control={control}
                rules={{ required: 'Pasirinkite pardavėją.' }}
                render={({ field }) => (
                  <Combobox
                    id="vendorId"
                    label="Pardavėjas"
                    required
                    allLabel="– pasirinkite –"
                    value={field.value}
                    invalid={errors.vendorId !== undefined}
                    describedBy={errors.vendorId ? 'vendorId-error' : undefined}
                    options={vendors.map((v) => ({ value: String(v.id), label: v.name }))}
                    onChange={(value) => {
                      field.onChange(value);
                      // Patogumas: pasirinkus pardavėją, pasiūloma jo kategorija (jei dar nepasirinkta)
                      const vendor = vendors.find((v) => String(v.id) === value);
                      if (vendor && getValues('category') === '') {
                        setValue('category', vendor.category, { shouldValidate: true });
                        applyCategoryDefaults(vendor.category);
                      }
                    }}
                  />
                )}
              />
              {errors.vendorId && (
                <p id="vendorId-error" className="field-error" role="alert">
                  {errors.vendorId.message}
                </p>
              )}
            </div>

            <div className="field">
              <Controller
                name="projectId"
                control={control}
                // deps – pakeitus projektą, data patikrinama iš naujo (projekto laikotarpis, R8)
                rules={{ required: 'Pasirinkite projektą.', deps: ['expenseDate'] }}
                render={({ field }) => (
                  <Combobox
                    id="projectId"
                    label="Projektas"
                    required
                    allLabel="– pasirinkite –"
                    value={field.value}
                    invalid={errors.projectId !== undefined}
                    describedBy={errors.projectId ? 'projectId-error' : undefined}
                    options={projects.map((pr) => ({ value: String(pr.id), label: `${pr.code} – ${pr.name}` }))}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.projectId && (
                <p id="projectId-error" className="field-error" role="alert">
                  {errors.projectId.message}
                </p>
              )}
            </div>

            <Field label="Kategorija" htmlFor="category" required error={errors.category?.message}>
              {(a11y) => (
                <select
                  {...a11y}
                  className="input"
                  {...register('category', {
                    required: 'Pasirinkite kategoriją.',
                    deps: ['participants'],
                    onChange: (event: { target: { value: string } }) => applyCategoryDefaults(event.target.value),
                  })}
                >
                  <option value="">– pasirinkite –</option>
                  {categoryOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </Field>

          </div>
        </div>

        <div className="form-section" role="group" aria-labelledby="sec-amount">
          <div className="form-section-head">
            <h2 id="sec-amount">Suma ir PVM</h2>
            <p>Kaip parašyta dokumente.</p>
          </div>
          <div className="form-grid">
            <Field label="Suma su PVM, €" htmlFor="amount" required error={errors.amount?.message} hint="Pvz., 12,40">
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('amount', {
                    validate: (value) => {
                      if (value.trim() === '') return 'Įveskite sumą.';
                      const parsed = parseAmount(value);
                      if (parsed === null) return 'Suma – skaičius su ne daugiau kaip 2 skaitmenimis po kablelio, pvz., 12,40.';
                      return (parsed >= 0.01 && parsed <= 100000) || 'Suma – nuo 0,01 iki 100 000 €.';
                    },
                    deps: ['vatAmount'],
                    onChange: resetManualVat,
                  })}
                />
              )}
            </Field>

            <Field label="Dokumento tipas" htmlFor="documentType" required hint="PVM atskaitomas tik iš PVM sąskaitos faktūros">
              {(a11y) => (
                <select {...a11y} className="input" {...register('documentType')}>
                  {documentOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label="PVM tarifas" htmlFor="vatRate" required>
              {(a11y) => (
                <select {...a11y} className="input" {...register('vatRate', { deps: ['vatAmount'], onChange: resetManualVat })}>
                  {VAT_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate} %
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field
              label="PVM suma, €"
              htmlFor="vatAmount"
              error={errors.vatAmount?.message}
              hint={
                computedVat === null
                  ? 'Palikus tuščią, apskaičiuojama pagal tarifą.'
                  : `Palikus tuščią, bus ${formatMoney(computedVat)}. Pildykite tik jei dokumente kitaip.`
              }
            >
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('vatAmount', {
                    // R13: 0 ≤ PVM ≤ didžiausias galimas (21 %); kai tarifas 0 % – PVM tik 0
                    validate: (value, values) => {
                      if (value.trim() === '') return true;
                      const vat = parseAmount(value);
                      if (vat === null) return 'PVM – skaičius, pvz., 2,10.';
                      if (values.vatRate === '0' && vat !== 0) return 'Kai tarifas 0 %, PVM turi būti 0.';
                      const gross = parseAmount(values.amount);
                      if (gross !== null && Math.round(vat * 100) > Math.round(maxVat(gross) * 100)) {
                        return `PVM negali būti didesnis nei ${formatMoney(maxVat(gross))}.`;
                      }
                      return true;
                    },
                  })}
                />
              )}
            </Field>
          </div>
          {duplicate && (
            <Notice kind="danger" title={`Tokia išlaida jau yra – #${duplicate.id}`}>
              {duplicate.vendorName}, {duplicate.expenseDate}, {formatMoney(duplicate.amount)}, Nr. {duplicate.receiptNumber}. Tos pačios
              išlaidos pateikti dar kartą negalima – patikrinkite sumą ir dokumento numerį arba{' '}
              <Link to={`/expenses/${duplicate.id}`}>atidarykite esamą</Link>.
            </Notice>
          )}
          {/* R14: įspėjimas netrukdo pateikti – tik pataria; vadovas ir buhalteris matys tą patį įspėjimą */}
          {showInvoiceWarning && (
            <Notice kind="warning">
              Kasos kvitas virš {formatMoney(cashReceiptLimit(category))} apskaitai netinka – paprašykite pardavėjo sąskaitos faktūros.
            </Notice>
          )}
        </div>

        <div className="form-section" role="group" aria-labelledby="sec-document">
          <div className="form-section-head">
            <h2 id="sec-document">Dokumentas ir aprašymas</h2>
            <p>Pagal numerį ir failą vadovas bei buhalterija sutikrina išlaidą.</p>
          </div>
          <div className="form-grid">
            <Field label="Dokumento Nr." htmlFor="receiptNumber" required error={errors.receiptNumber?.message} hint="Pvz., CK-2026-0412">
              {(a11y) => (
                <input
                  {...a11y}
                  className="input upper mono"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="characters" /* iPhone: didžiosios raidės be Shift */
                  autoCorrect="off"
                  {...register('receiptNumber', {
                    validate: (value) =>
                      RECEIPT_NUMBER.test(value.trim().toUpperCase()) || 'Dokumento Nr.: 3–30 raidžių, skaitmenų, „-“ arba „/“.',
                  })}
                />
              )}
            </Field>

            {/* Aprašymas per visą plotį: tekstas ilgesnis už kitus laukus */}
            <div className="span-2">
              <Field label="Aprašymas" htmlFor="description" required error={errors.description?.message} hint="Kam ir kodėl išleista, pvz., „Degalai kelionei pas klientą į Klaipėdą“">
                {(a11y) => (
                  <textarea
                    {...a11y}
                    className="input"
                    rows={3}
                    maxLength={300}
                    {...register('description', {
                      // Ilgis skaičiuojamas be tarpų kraštuose – kaip serveryje
                      validate: (value) => {
                        const length = value.trim().length;
                        return (length >= 5 && length <= 300) || 'Aprašymas – nuo 5 iki 300 ženklų.';
                      },
                    })}
                  />
                )}
              </Field>
            </div>

            {/* R15: reprezentacijai privaloma nurodyti, kas dalyvavo ir kodėl – kitaip tokių išlaidų negalima pagrįsti */}
            {category === 'Reprezentacija' && (
              <div className="span-2">
                <Field
                  label="Dalyviai ir tikslas"
                  htmlFor="participants"
                  required
                  error={errors.participants?.message}
                  hint="Kas dalyvavo ir koks susitikimo tikslas, pvz., „UAB Klientas – J. Jonaitis; sutarties aptarimas“"
                >
                  {(a11y) => (
                    <textarea
                      {...a11y}
                      className="input"
                      rows={2}
                      maxLength={300}
                      {...register('participants', {
                        validate: (value, values) => values.category !== 'Reprezentacija' || value.trim().length >= 5 || 'Nurodykite dalyvius ir tikslą.',
                      })}
                    />
                  )}
                </Field>
              </div>
            )}
          </div>

          {note}
        </div>

        <div className="form-actions">
          {/* „Atšaukti“ – aiškus adresas, ne „atgal“: atidarius formą tiesiogiai, atgal nebūtų kur grįžti (NF7) */}
          <Link to={cancelTo} className="btn btn-quiet">
            Atšaukti
          </Link>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {submitLabel}
          </button>
        </div>
      </form>
    </section>
  );
}
