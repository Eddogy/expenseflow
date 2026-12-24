// One form for a new expense and for correcting one; the screen decides what happens with the request.
import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useController, useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { ApiError, errorMessage } from '@/api/errors';
import { myExpensesQuery } from '@/api/queries';
import type { ExpenseFormLookups, ExpenseRequest, VendorOption } from '@/api/types';
import type { ReceiptPhoto } from '@/api/upload';
import { toExpenseRequest, type ExpenseFormValues } from '@/lib/expenseForm';
import { formatAmount, formatMoney, formatPercent, parseAmount, RECEIPT_NUMBER, validateExpenseDate } from '@/lib/format';
import { categoryLabel, categoryValues, documentLabel, documentTypeValues } from '@/lib/labels';
import type { PhotoSource } from '@/lib/photo';
import { readReceipt } from '@/lib/readReceipt';
import { useReceiptPhoto } from '@/lib/useReceiptPhoto';
import { canNameBuyer, maxVat, vatFromGross } from '@/lib/vat';
import { fixed, makeStyles } from '@/theme';

import { useFieldPlace } from './fieldPlaces';
import { CheckField, DateField, FormSheet, SelectField, TextField } from './FormFields';
import { FormFrame } from './FormFrame';
import { NewVendor } from './NewVendor';
import { Notice } from './Notice';
import { PageHeader } from './PageHeader';
import { ReceiptPicture } from './ReceiptPicture';
import { VatAnswer } from './VatAnswer';

// Fields that an error of the server can stand next to
const fieldNames = ['expenseDate', 'vendorId', 'projectId', 'category', 'amount', 'vatRate', 'vatAmount', 'documentType', 'receiptNumber', 'description', 'participants'] as const;

interface ExpenseFormProps {
  title: string;
  back: string;
  actions?: ReactNode;
  /** Said above the form, e.g. why the manager returned the expense. */
  note?: ReactNode;
  lookups: ExpenseFormLookups;
  defaultValues: ExpenseFormValues;
  /** "Today" in Lithuanian time. */
  today: string;
  submitTitle: string;
  /** When correcting: the expense itself (it is not its own duplicate) and its saved date. */
  expenseId?: number;
  originalDate?: string;
  /** A new expense can have a photo; `initialPhoto` was taken before the form opened. */
  withPhoto?: boolean;
  initialPhoto?: ReceiptPhoto | null;
  /** Throws when it fails; the form then shows the error. */
  onSubmit: (request: ExpenseRequest, photo: ReceiptPhoto | null, vendorName: string) => Promise<void>;
}

export function ExpenseForm({ title, back, actions, note, lookups, defaultValues, today, submitTitle, expenseId, originalDate, withPhoto = false, initialPhoto = null, onSubmit }: ExpenseFormProps) {
  const { t } = useTranslation();
  const { control, handleSubmit, setValue, getValues, setError, formState } = useForm<ExpenseFormValues>({ defaultValues });
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false); // stays true after success: the screen is already leaving
  const [newVendor, setNewVendor] = useState(false);
  const { company, vendors, projects } = lookups;

  const values = useWatch({ control }) as ExpenseFormValues;
  const amount = parseAmount(values.amount);
  const vendor = vendors.find((v) => String(v.id) === values.vendorId);
  const vendorHasVat = vendor?.vatCode !== ''; // without a VAT number the seller may not charge VAT at all
  const category = categoryValues.find((c) => c === values.category);
  const documentType = documentTypeValues.find((d) => d === values.documentType);
  const computedVat = amount === null ? null : vatFromGross(amount, Number(values.vatRate));
  const vatAmount = values.vatAmount.trim() === '' ? computedVat : parseAmount(values.vatAmount);
  const duplicate = useDuplicate(values, expenseId);

  const receipt = useReceipt({ lookups, today, initialPhoto, getValues, fill });

  /** Puts in what the phone read. */
  function fill(updates: Partial<ExpenseFormValues>) {
    for (const [name, value] of Object.entries(updates) as [keyof ExpenseFormValues, string][]) {
      setValue(name, value, { shouldValidate: formState.isSubmitted });
    }
    const chosen = vendors.find((v) => String(v.id) === updates.vendorId);
    if (chosen) applyVendor(chosen);
    else if (updates.category) applyCategory(updates.category);
  }

  function applyRate(rate: number) {
    if (String(rate) === getValues('vatRate')) return;
    setValue('vatRate', String(rate));
    setValue('vatAmount', '');
  }

  function applyCategory(value: string) {
    const rate = lookups.categories.find((c) => c.category === value)?.defaultVatRate; // 12% for accommodation
    const seller = vendors.find((v) => String(v.id) === getValues('vendorId'));
    if (rate !== undefined && seller?.vatCode !== '') applyRate(rate);
  }

  /** A vendor suggests what this person chose for it the last time; a vendor without VAT leaves only 0%. */
  function applyVendor(chosen: VendorOption) {
    if (getValues('category') === '' && chosen.category !== 'Other') setValue('category', chosen.category, { shouldValidate: formState.isSubmitted });
    if (chosen.vatCode === '') applyRate(0);
    else applyCategory(getValues('category') || 'Other');
  }

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const request = toExpenseRequest(v);
    if (!request) return;
    setSending(true);
    try {
      await onSubmit(request, receipt.photo, vendor?.name ?? '');
    } catch (e) {
      setSending(false);
      const errors = e instanceof ApiError ? e.fieldErrors : {};
      const own = fieldNames.filter((name) => errors[name]);
      own.forEach((name) => setError(name, { type: 'server', message: errors[name]?.join(' ') }));
      const others = Object.keys(errors).filter((name) => !(fieldNames as readonly string[]).includes(name)).flatMap((name) => errors[name] ?? []);
      if (own.length === 0) setFormError(errorMessage(e));
      else if (others.length > 0) setFormError(others.join(' '));
    }
  });

  return (
    <FormFrame
      top={
        <PageHeader title={title} back={back} actions={actions}>
          <BigAmount control={control} onTyped={() => setValue('vatAmount', '')} />
        </PageHeader>
      }
      error={formError}
      marked={Object.keys(formState.errors).length > 0}
      attempts={formState.submitCount}
      changed={formState.isDirty || (receipt.photo !== null && receipt.photo !== initialPhoto)}
      submitTitle={submitTitle}
      busy={sending}
      onSubmit={() => void submit()}
    >
      {note}
      {withPhoto && <ReceiptPicture uri={receipt.uri} reading={receipt.reading} message={receipt.message} onTake={receipt.take} onRemove={receipt.remove} />}

      {/* What is printed on the document, in the order it is usually read */}
      <FormSheet title={t('On the document')}>
        {newVendor ? (
          <NewVendor
            onCancel={() => setNewVendor(false)}
            onChosen={(chosen) => {
              setValue('vendorId', String(chosen.id), { shouldValidate: true });
              applyVendor(chosen);
              setNewVendor(false);
            }}
          />
        ) : (
          <SelectField
            control={control}
            name="vendorId"
            label={t('Vendor')}
            required
            options={vendors.map((v) => ({ value: String(v.id), label: v.name, note: v.vatCode }))}
            rules={{ required: t('Choose a vendor.') }}
            onSelected={(id) => {
              const chosen = vendors.find((v) => String(v.id) === id);
              if (chosen) applyVendor(chosen);
            }}
            other={{ label: t('Not in the list? Add the seller by its VAT number'), onPress: () => setNewVendor(true) }}
          />
        )}
        <DateField
          control={control}
          name="expenseDate"
          label={t('Date')}
          required
          max={today}
          rules={{
            validate: (value, all) => {
              const result = validateExpenseDate(value, today, originalDate ?? null, lookups.hireDate);
              if (result !== true) return result;
              const project = projects.find((p) => String(p.id) === all.projectId);
              return (
                !project ||
                (value >= project.startDate && (project.endDate === null || value <= project.endDate)) ||
                t('The date must be within the project period ({{startDate}} – {{endDate}}).', { startDate: project.startDate, endDate: project.endDate ?? '…' })
              );
            },
          }}
        />
        <SelectField control={control} name="documentType" label={t('Document type')} required options={documentTypeValues.map((d) => ({ value: d, label: documentLabel(d) }))} />
        <TextField
          control={control}
          name="receiptNumber"
          label={t('Document no.')}
          required
          hint={t('E.g. 190/098')}
          rules={{ validate: (value) => RECEIPT_NUMBER.test(value.trim().toUpperCase()) || t('Document no.: 3–30 letters, digits, "-" or "/".') }}
          input={{ autoCapitalize: 'characters', maxLength: 30 }}
        />
        <SelectField
          control={control}
          name="vatRate"
          label={t('VAT rate')}
          required
          hint={vendorHasVat ? undefined : t('This vendor is not a VAT payer')}
          options={lookups.vatRates.filter((rate) => vendorHasVat || rate === 0).map((rate) => ({ value: String(rate), label: formatPercent(rate) }))}
          onSelected={() => setValue('vatAmount', '')}
        />
        {values.vatRate !== '0' && (
          <TextField
            control={control}
            name="vatAmount"
            label={t('VAT amount, €')}
            hint={
              computedVat === null
                ? t('If left empty, it is calculated from the rate.')
                : t('If left empty, it will be {{computedVat}}. Fill in only if the document says otherwise.', { computedVat: formatMoney(computedVat) })
            }
            rules={{
              validate: (value, all) => {
                if (value.trim() === '') return true;
                const vat = parseAmount(value);
                if (vat === null) return t('VAT is a number, e.g. 2.10.');
                const most = maxVat(parseAmount(all.amount) ?? 0);
                return most === 0 || Math.round(vat * 100) <= Math.round(most * 100) || t('VAT cannot be more than {{gross}}.', { gross: formatMoney(most) });
              },
            }}
            input={{ keyboardType: 'decimal-pad', maxLength: 10 }}
          />
        )}
        {documentType && canNameBuyer(documentType, category ?? '', amount) && (
          <CheckField
            control={control}
            name="buyerNamed"
            label={t('{{company}} is printed on the receipt', { company: company.name })}
            hint={t('The till prints it when you show the company card. Written by hand does not count.')}
          />
        )}
        {duplicate && (
          <Notice
            text={t('This expense already exists – #{{id}}', { id: duplicate.id }) + `. ${duplicate.vendorName}, ${duplicate.expenseDate}, ${formatMoney(duplicate.amount)}, ${t('no.')} ${duplicate.receiptNumber}.`}
          />
        )}
        {amount !== null && vatAmount !== null && vendor && category && documentType && (
          <VatAnswer amount={amount} vatAmount={vatAmount} documentType={documentType} category={category} buyerNamed={values.buyerNamed} vendorVatCode={vendor.vatCode} company={company} />
        )}
      </FormSheet>

      {/* What only the person who paid knows */}
      <FormSheet title={t('What it was for')}>
        <SelectField
          control={control}
          name="category"
          label={t('Category')}
          required
          options={categoryValues.map((c) => ({ value: c, label: categoryLabel(c) }))}
          onSelected={applyCategory}
          rules={{ required: t('Choose a category.') }}
        />
        <SelectField
          control={control}
          name="projectId"
          label={t('Project')}
          required
          options={projects.map((p) => ({ value: String(p.id), label: p.name, note: p.code }))}
          rules={{ required: t('Choose a project.'), deps: ['expenseDate'] }}
        />
        <TextField
          control={control}
          name="description"
          label={t('Description')}
          required
          hint={t('For what and why, e.g. "Fuel for a trip to a client in Klaipėda"')}
          rules={{
            // The length without spaces at the ends, as on the server
            validate: (value) => (value.trim().length >= 5 && value.trim().length <= 300) || t('The description must be 5 to 300 characters long.'),
          }}
          input={{ multiline: true, maxLength: 300 }}
        />
        {category === 'ClientEntertainment' && (
          <TextField
            control={control}
            name="participants"
            label={t('Participants and purpose')}
            required
            hint={t('Who took part and what the meeting was about, e.g. "Client Ltd – J. Smith; contract terms"')}
            rules={{ validate: (value) => value.trim().length >= 5 || t('Enter the participants and the purpose.') }}
            input={{ multiline: true, maxLength: 300 }}
          />
        )}
        <CheckField control={control} name="companyCard" label={t("Paid with the company's bank card")} hint={t('Then nothing is paid back to you.')} />
      </FormSheet>
    </FormFrame>
  );
}

/** The same vendor, day, and amount or document number among the expenses that the phone already has. The server checks all of them. */
function useDuplicate(values: ExpenseFormValues, expenseId: number | undefined) {
  const mine = useInfiniteQuery(myExpensesQuery()).data?.pages.flatMap((p) => p.items);
  const amount = parseAmount(values.amount);
  const number = values.receiptNumber.trim().toUpperCase();
  return mine?.find(
    (e) =>
      e.id !== expenseId &&
      String(e.vendorId) === values.vendorId &&
      e.expenseDate === values.expenseDate &&
      ((amount !== null && Math.round(e.amount * 100) === Math.round(amount * 100)) || (number !== '' && e.receiptNumber.toUpperCase() === number)),
  );
}

interface ReceiptOptions {
  lookups: ExpenseFormLookups;
  today: string;
  initialPhoto: ReceiptPhoto | null;
  getValues: () => ExpenseFormValues;
  fill: (updates: Partial<ExpenseFormValues>) => void;
}

/** The photo of the form: taking it, reading it, and telling what was read. */
function useReceipt({ lookups, today, initialPhoto, getValues, fill }: ReceiptOptions) {
  const takePhoto = useReceiptPhoto();
  const [photo, setPhoto] = useState(initialPhoto);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef<string | null>(null); // a photo taken again makes the reading of the first one useless

  const read = useCallback(
    async (uri: string) => {
      latest.current = uri;
      setPhoto({ uri, recognition: null });
      setMessage(null);
      setReading(true);
      const result = await readReceipt(uri, getValues, lookups, today);
      if (latest.current !== uri) return;
      setReading(false);
      setPhoto(result.photo);
      setMessage(result.message);
      fill(result.updates);
    },
    // `fill` is new on every render, but it only passes values to the form
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getValues, lookups, today],
  );

  // A photo taken on the home screen is read as soon as the form opens
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initialPhoto || initialPhoto.recognition) return;
    started.current = true;
    void read(initialPhoto.uri);
  }, [initialPhoto, read]);

  return {
    photo,
    uri: photo?.uri ?? null,
    reading,
    message,
    take: (source: PhotoSource) => void takePhoto(source).then((uri) => (uri ? read(uri) : undefined)),
    remove: () => {
      latest.current = null;
      setReading(false);
      setPhoto(null);
      setMessage(null);
    },
  };
}

/** "How much" is what people think of first, so the amount is typed into the black top, as large as it is shown later. */
function BigAmount({ control, onTyped }: { control: Control<ExpenseFormValues>; onTyped: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { field, fieldState } = useController({
    control,
    name: 'amount',
    rules: {
      validate: (value) => {
        if (value.trim() === '') return t('Enter the amount.');
        const amount = parseAmount(value);
        if (amount === null) return t('The amount is a number with up to 2 decimals, e.g. 12.40.');
        return (amount >= 0.01 && amount <= 100000) || t('The amount must be between €0.01 and €100,000.');
      },
    },
  });
  const error = fieldState.error?.message;
  const place = useFieldPlace(error);
  return (
    <View ref={place} collapsable={false} style={styles.amount}>
      <Text style={styles.amountLabel}>{t('Amount incl. VAT, €')}</Text>
      <TextInput
        style={[styles.amountInput, error ? styles.amountWrong : undefined]}
        value={field.value}
        onChangeText={(text) => {
          field.onChange(text);
          onTyped();
        }}
        onBlur={field.onBlur}
        keyboardType="decimal-pad"
        keyboardAppearance="dark"
        maxLength={10}
        placeholder={formatAmount(0)}
        placeholderTextColor="#5d7a6d"
        accessibilityLabel={t('Amount incl. VAT, €')}
        cursorColor={fixed.mint}
        selectionHandleColor={fixed.mint}
        selectionColor="rgba(61,220,151,0.35)"
        maxFontSizeMultiplier={1.3}
      />
      {error && (
        <Text style={styles.amountError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  amount: { marginTop: 14 },
  amountLabel: { fontSize: 15, lineHeight: 21, color: fixed.nightMuted },
  amountInput: {
    fontSize: 42,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: fixed.white,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: '#55766a',
    fontVariant: ['tabular-nums'],
  },
  amountWrong: { borderBottomColor: fixed.nightDanger },
  amountError: { fontSize: 15, fontWeight: '500', lineHeight: 21, color: fixed.nightDanger, marginTop: 8 },
}));
