import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { myExpensesQuery } from '../../api/queries.ts';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { validateExpenseDate } from '../../lib/dates.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { formatMoney, formatPercent, parseAmount } from '../../lib/format.ts';
import { categoryLabel, categoryValues, documentTypeLabel, documentTypeValues } from '../../lib/labels.ts';
import { RECEIPT_NUMBER } from '../../lib/patterns.ts';
import { canNameBuyer, defaultVatRate, maxVat, VAT_RATES, vatFromGross } from '../../lib/vat.ts';
import type { CompanyCard, ExpenseCategory, VendorOption } from '../../api/types.ts';
import { NewVendor } from './NewVendor.tsx';
import { VatAnswer } from './VatAnswer.tsx';
import { toExpenseRequest, type ExpenseFormValues, type ExpenseRequest } from './expenseFormValues.ts';

// The expense form. Its fields depend on each other: category → VAT rate, client entertainment →
// participants, a till receipt → whether the VAT comes back. The checks are the same as on the server.

// Fields that the server can return an error for (shown next to the field)
const fieldNames = ['expenseDate', 'vendorId', 'projectId', 'category', 'amount', 'vatRate', 'vatAmount', 'documentType', 'description', 'participants', 'receiptNumber'] as const;

export interface FormProject {
  id: number;
  code: string;
  name: string;
  startDate: string;
  endDate: string | null;
}

interface ExpenseFormProps {
  defaultValues: ExpenseFormValues;
  /** Vendors and projects to choose from (active ones; when correcting, also the current one even if it is no longer active). */
  vendors: readonly VendorOption[];
  projects: readonly FormProject[];
  /** Our company, for the seller who writes an invoice. */
  company: CompanyCard;
  /** "Today" in Lithuanian time and the hire date, for checking the date. */
  today: string;
  hireDate: string | null;
  /** When correcting: the original date, because the 90-day limit does not apply to an unchanged date. null for a new expense. */
  originalDate: string | null;
  submitLabel: string;
  cancelTo: string;
  /** Sends the request. If the server refuses (ApiError), the form shows the errors next to the fields or above the form. */
  onSubmit: (request: ExpenseRequest) => void | Promise<unknown>;
  /** Extra text above the buttons (e.g. that a corrected expense goes to the manager again). */
  note?: ReactNode;
  /** The number of the expense being corrected: the search for duplicates skips it. A new one has none. */
  expenseId?: number;
}

export function ExpenseForm({ defaultValues, vendors, projects, company, today, hireDate, originalDate, submitLabel, cancelTo, onSubmit, note, expenseId }: ExpenseFormProps) {
  const { t } = useTranslation();
  // Errors appear after clicking the button, and later as soon as the field is corrected
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({ defaultValues, mode: 'onSubmit', reValidateMode: 'onChange' });

  const [category, amountText, vatRate, vatText, documentType, buyerNamed] = useWatch({ control, name: ['category', 'amount', 'vatRate', 'vatAmount', 'documentType', 'buyerNamed'] });

  // A duplicate warning while the form is being filled in: the same vendor and date, and the same amount or document no.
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
  const vatAmount = vatText.trim() === '' ? computedVat : parseAmount(vatText);
  const vendor = vendors.find((v) => String(v.id) === dupVendor);
  const vendorHasVat = vendor?.vatCode !== ''; // without a VAT number the seller may not charge VAT at all
  const [newVendor, setNewVendor] = useState<string | null>(null); // the VAT number typed so far, or null when the list is shown

  // After a new amount or rate, the VAT typed by hand is cleared
  function resetManualVat() {
    if (getValues('vatAmount') !== '') setValue('vatAmount', '', { shouldValidate: true });
  }

  /** Choosing a vendor suggests what this person chose for it the last time; a vendor without VAT leaves only 0%. */
  function applyVendor(chosen: VendorOption) {
    const suggests = getValues('category') === '' && chosen.category !== 'Other';
    if (suggests) setValue('category', chosen.category, { shouldValidate: true });
    if (chosen.vatCode === '') applyRate(0);
    else if (suggests || !vendorHasVat) applyRate(defaultVatRate(getValues('category') || 'Other'));
  }

  function applyRate(rate: number) {
    if (String(rate) === getValues('vatRate')) return;
    setValue('vatRate', String(rate));
    resetManualVat();
  }

  // A new category brings its default VAT rate
  function applyCategoryDefaults(value: string) {
    if (value !== '' && vendorHasVat) applyRate(defaultVatRate(value as ExpenseCategory));
  }

  // Errors that belong to no single field (e.g. a duplicate) are shown above the form
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // The button is off while sending, so a double click does not create two expenses
  const submit: SubmitHandler<ExpenseFormValues> = async (values) => {
    setFormErrors([]);
    try {
      await onSubmit(toExpenseRequest(values));
    } catch (error) {
      // The server's field errors go next to the fields, the rest above the form
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError(); // scroll to the error, so that the user sees it
    }
  };

  return (
    <section className="sheet form-sheet">
      {/* noValidate: our own errors next to the fields, not the bubbles of the browser */}
      {/* With errors, scroll to the first one; otherwise it would stay off the screen */}
      <form noValidate onSubmit={handleSubmit(submit, () => scrollToFirstError())}>
        {formErrors.length > 0 && (
          <Notice kind="danger" title={t('Could not save')}>
            {formErrors.join(' ')}
          </Notice>
        )}
        {/* What is printed on the document, in the order it is usually read */}
        <fieldset className="form-part">
          <legend>{t('On the document')}</legend>
          <div className="form-grid">
            <div className="field span-2">
              <Controller
                name="vendorId"
                control={control}
                rules={{ required: t('Choose a vendor.') }}
                render={({ field }) => (
                  newVendor !== null ? (
                    <NewVendor
                      initialCode={newVendor}
                      onChosen={(chosen) => {
                        field.onChange(String(chosen.id));
                        applyVendor(chosen);
                        setNewVendor(null);
                      }}
                      onCancel={() => setNewVendor(null)}
                    />
                  ) : (
                  <Combobox
                    id="vendorId"
                    label={t('Vendor')}
                    required
                    allLabel={t('– choose –')}
                    value={field.value}
                    invalid={errors.vendorId !== undefined}
                    describedBy={errors.vendorId ? 'vendorId-error' : undefined}
                    options={vendors.map((v) => ({ value: String(v.id), label: v.name, search: v.vatCode }))}
                    // What was typed is passed on only when it looks like a VAT number
                    whenEmpty={{ label: t('Not in the list – add by VAT number'), onChoose: (typed) => setNewVendor(/\d{5}/.test(typed) ? typed : '') }}
                    onChange={(value) => {
                      field.onChange(value);
                      const chosen = vendors.find((v) => String(v.id) === value);
                      if (chosen) applyVendor(chosen);
                    }}
                  />
                  )
                )}
              />
              {newVendor === null && (
                <button type="button" className="link-button" onClick={() => setNewVendor('')}>
                  {t('Not in the list? Add the seller by its VAT number')}
                </button>
              )}
              {errors.vendorId && (
                <p id="vendorId-error" className="field-error" role="alert">
                  {errors.vendorId.message}
                </p>
              )}
            </div>

            <div className="field">
              <Controller
                name="expenseDate"
                control={control}
                rules={{
                  validate: (value, values) => {
                    const result = validateExpenseDate(value, today, originalDate, hireDate);
                    if (result !== true) return result;
                    // The date must be within the project's dates
                    const project = projects.find((p) => String(p.id) === values.projectId);
                    if (project && (value < project.startDate || (project.endDate !== null && value > project.endDate))) {
                      return t('The date must be within the project period ({{startDate}} – {{endDate}}).', { startDate: project.startDate, endDate: project.endDate ?? '…' });
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <DateField label={t('Date')} required value={field.value} onChange={field.onChange} max={today} invalid={errors.expenseDate !== undefined} />
                )}
              />
              {errors.expenseDate && (
                <p className="field-error" role="alert">
                  {errors.expenseDate.message}
                </p>
              )}
            </div>

            <Field label={t('Amount incl. VAT, €')} htmlFor="amount" required error={errors.amount?.message} hint={t('E.g. 12.40')}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('amount', {
                    validate: (value) => {
                      if (value.trim() === '') return t('Enter the amount.');
                      const parsed = parseAmount(value);
                      if (parsed === null) return t('The amount is a number with up to 2 decimals, e.g. 12.40.');
                      return (parsed >= 0.01 && parsed <= 100000) || t('The amount must be between €0.01 and €100,000.');
                    },
                    deps: ['vatAmount'],
                    onChange: resetManualVat,
                  })}
                />
              )}
            </Field>

            <Field label={t('Document type')} htmlFor="documentType" required>
              {(a11y) => (
                <select {...a11y} className="input" {...register('documentType')}>
                  {documentTypeValues.map((value) => (
                    <option key={value} value={value}>
                      {documentTypeLabel(value)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label={t('Document no.')} htmlFor="receiptNumber" required error={errors.receiptNumber?.message} hint={t('E.g. 190/098')}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input upper mono"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="characters" /* iPhone: capital letters without Shift */
                  autoCorrect="off"
                  {...register('receiptNumber', {
                    validate: (value) =>
                      RECEIPT_NUMBER.test(value.trim().toUpperCase()) || t('Document no.: 3–30 letters, digits, "-" or "/".'),
                  })}
                />
              )}
            </Field>

            <Field label={t('VAT rate')} htmlFor="vatRate" required hint={!vendorHasVat && t('This vendor is not a VAT payer')}>
              {(a11y) => (
                <select {...a11y} className="input" {...register('vatRate', { deps: ['vatAmount'], onChange: resetManualVat })}>
                  {VAT_RATES.filter((rate) => vendorHasVat || rate === 0).map((rate) => (
                    <option key={rate} value={rate}>
                      {formatPercent(rate)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field
              label={t('VAT amount, €')}
              htmlFor="vatAmount"
              error={errors.vatAmount?.message}
              hint={
                computedVat === null
                  ? t('If left empty, it is calculated from the rate.')
                  : t('If left empty, it will be {{computedVat}}. Fill in only if the document says otherwise.', { computedVat: formatMoney(computedVat) })
              }
            >
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  {...register('vatAmount', {
                    // 0 ≤ VAT ≤ 21%; with a 0% rate VAT can only be 0
                    validate: (value, values) => {
                      if (value.trim() === '') return true;
                      const vat = parseAmount(value);
                      if (vat === null) return t('VAT is a number, e.g. 2.10.');
                      if (values.vatRate === '0' && vat !== 0) return t('With a 0% rate, VAT must be 0.');
                      const gross = parseAmount(values.amount);
                      if (gross !== null && Math.round(vat * 100) > Math.round(maxVat(gross) * 100)) {
                        return t('VAT cannot be more than {{gross}}.', { gross: formatMoney(maxVat(gross)) });
                      }
                      return true;
                    },
                  })}
                />
              )}
            </Field>

            {canNameBuyer(documentType, category, amount) && (
              <label className="checkbox span-2 form-check">
                <input type="checkbox" {...register('buyerNamed')} />
                <span>
                  {t('{{company}} is printed on the receipt', { company: company.name })}
                  <small>{t('The till prints it when you show the company card. Written by hand does not count.')}</small>
                </span>
              </label>
            )}
          </div>
          {duplicate && (
            <Notice kind="danger" title={t('This expense already exists – #{{id}}', { id: duplicate.id })}>
              {t('{{vendor}}, {{date}}, {{amount}}, no. {{number}}. The same expense cannot be submitted twice: check the amount and the document number.', {
                vendor: duplicate.vendorName,
                date: duplicate.expenseDate,
                amount: formatMoney(duplicate.amount),
                number: duplicate.receiptNumber,
              })}{' '}
              <Link to={`/expenses/${duplicate.id}`}>{t('Open the existing one')}</Link>
            </Notice>
          )}
          {amount !== null && vatAmount !== null && vendor && (
            <VatAnswer
              amount={amount}
              vatAmount={vatAmount}
              documentType={documentType}
              category={category}
              buyerNamed={buyerNamed}
              vendorVatCode={vendor.vatCode}
              company={company}
            />
          )}
        </fieldset>

        {/* What only the person who paid knows */}
        <fieldset className="form-part">
          <legend>{t('What it was for')}</legend>
          <div className="form-grid">
            <Field label={t('Category')} htmlFor="category" required error={errors.category?.message}>
              {(a11y) => (
                <select
                  {...a11y}
                  className="input"
                  {...register('category', {
                    required: t('Choose a category.'),
                    deps: ['participants'],
                    onChange: (event: { target: { value: string } }) => applyCategoryDefaults(event.target.value),
                  })}
                >
                  <option value="">{t('– choose –')}</option>
                  {categoryValues.map((value) => (
                    <option key={value} value={value}>
                      {categoryLabel(value)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <div className="field">
              <Controller
                name="projectId"
                control={control}
                // A new project means checking the date again
                rules={{ required: t('Choose a project.'), deps: ['expenseDate'] }}
                render={({ field }) => (
                  <Combobox
                    id="projectId"
                    label={t('Project')}
                    required
                    allLabel={t('– choose –')}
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

            <div className="span-2">
              <Field label={t('Description')} htmlFor="description" required error={errors.description?.message} hint={t('For what and why, e.g. "Fuel for a trip to a client in Klaipėda"')}>
                {(a11y) => (
                  <textarea
                    {...a11y}
                    className="input"
                    rows={3}
                    maxLength={300}
                    {...register('description', {
                      // The length without spaces at the ends, as on the server
                      validate: (value) => {
                        const length = value.trim().length;
                        return (length >= 5 && length <= 300) || t('The description must be 5 to 300 characters long.');
                      },
                    })}
                  />
                )}
              </Field>
            </div>

            {/* Client entertainment must name the participants and the purpose */}
            {category === 'ClientEntertainment' && (
              <div className="span-2">
                <Field
                  label={t('Participants and purpose')}
                  htmlFor="participants"
                  required
                  error={errors.participants?.message}
                  hint={t('Who took part and what the meeting was about, e.g. "Client Ltd – J. Smith; contract terms"')}
                >
                  {(a11y) => (
                    <textarea
                      {...a11y}
                      className="input"
                      rows={2}
                      maxLength={300}
                      {...register('participants', {
                        validate: (value, values) => values.category !== 'ClientEntertainment' || value.trim().length >= 5 || t('Enter the participants and the purpose.'),
                      })}
                    />
                  )}
                </Field>
              </div>
            )}

            <label className="checkbox span-2 form-check">
              <input type="checkbox" {...register('companyCard')} />
              <span>
                {t("Paid with the company's bank card")}
                <small>{t('Then nothing is paid back to you.')}</small>
              </span>
            </label>
          </div>

          {note}
        </fieldset>

        <div className="form-actions">
          {/* "Cancel" leads to a fixed address, not "back" */}
          <Link to={cancelTo} className="button button-quiet">
            {t('Cancel')}
          </Link>
          <button type="submit" className="button button-main" disabled={isSubmitting}>
            {submitLabel}
          </button>
        </div>
      </form>
    </section>
  );
}
