// One expense form for creating and correcting; the screen decides what happens on submit.
import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, errorMessage } from '@/api/errors';
import type { ExpenseFormLookups } from '@/api/types';
import type { ReceiptPhoto as Photo } from '@/api/upload';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { AmountField, FormCard, SelectField, TextField, type Option } from '@/components/FormFields';
import { Notice } from '@/components/Notice';
import { PageHeader } from '@/components/PageHeader';
import { valuesFromReceipt, type ExpenseFormValues, type ExpenseRequest } from '@/lib/expenseForm';
import { addDays, AMOUNT, parseAmount, RECEIPT_NUMBER, validateExpenseDate } from '@/lib/format';
import { categoryLabel, categoryValues, documentLabel, documentTypeValues } from '@/lib/labels';
import { CameraPermissionError, pickReceiptPhoto } from '@/lib/photo';
import { parseReceipt } from '@/lib/receiptParser';
import { canRecognizeText, recognizeText } from '@/lib/textRecognition';
import { makeStyles, useTheme } from '@/theme';

/** At most 5 documents per expense (the server checks the same). */
const MAX_RECEIPTS = 5;

// Names of the fields whose server errors can be shown next to the field.
const fieldNames: readonly (keyof ExpenseFormValues)[] = [
  'expenseDate', 'vendorId', 'projectId', 'category', 'amount', 'vatRate', 'documentType', 'receiptNumber', 'description', 'participants',
];
const isFormField = (name: string): name is keyof ExpenseFormValues => (fieldNames as readonly string[]).includes(name);


interface ExpenseFormProps {
  /** The screen title in the dark header and the text of the back link. */
  title: string;
  back: string;
  /** A short explanation under the title (e.g. why the manager rejected it). */
  subtitle?: string;
  lookups: ExpenseFormLookups;
  defaultValues: ExpenseFormValues;
  /** "Today" in Lithuanian time: the date limits and the "Today" / "Yesterday" buttons count from it. */
  today: string;
  submitTitle: string;
  /** When correcting: the saved date, which the 90-day limit does not apply to (same as on the server). */
  originalDate?: string;
  /** How many documents are already attached (when correcting): the text and the right to add more depend on it. */
  existingReceipts?: number;
  /** Content above the form, e.g. why the manager rejected it. */
  header?: ReactNode;
  /** Sends to the server and throws on failure; the form then shows the error next to the fields or at the top. */
  onSubmit: (request: ExpenseRequest, photo: Photo | null) => Promise<void>;
}

export function ExpenseForm({ title, back, subtitle, lookups, defaultValues, today, submitTitle, originalDate, existingReceipts = 0, header, onSubmit }: ExpenseFormProps) {
  const { t } = useTranslation();
  const { common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { toast, confirm } = useFeedback();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const [recognized, setRecognized] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setValue, getValues, setError, formState } = useForm<ExpenseFormValues>({ defaultValues });
  const category = useWatch({ control, name: 'category' });

  const vendorOptions: Option[] = lookups.vendors.map((v) => ({ value: String(v.id), label: `${v.name} (${v.vatCode})` }));
  const projectOptions: Option[] = lookups.projects.map((p) => ({ value: String(p.id), label: `${p.code} – ${p.name}` }));
  const categoryOptions: Option[] = categoryValues.map((c) => ({ value: c, label: categoryLabel(c) }));
  const documentOptions: Option[] = documentTypeValues.map((d) => ({ value: d, label: documentLabel(d) }));
  const rateOptions: Option[] = lookups.vatRates.map((r) => ({ value: String(r), label: t('{{rate}}%', { rate: r }) }));

  /** The default VAT rate of the category (12% for accommodation). */
  function applyDefaultRate(value: string) {
    const rate = lookups.categories.find((c) => c.category === value)?.defaultVatRate;
    if (rate !== undefined) setValue('vatRate', String(rate));
  }

  /**
   * ML Kit reads the text of the receipt, and the form fills only the empty fields.
   * The person sees everything and can correct it.
   */
  async function recognize(uri: string): Promise<Photo> {
    if (!canRecognizeText()) return { uri, recognition: null }; // Expo Go or a phone without Google Play services
    setRecognizing(true);
    setRecognized(null);
    try {
      const result = await recognizeText(uri);
      if (result.kind !== 'text') {
        // Say exactly why it failed, so that nobody blames the photo.
        setRecognized(
          result.kind === 'modelLoading'
            ? t('The phone is still downloading what it needs to read receipts. Tap "Again" in a minute, or fill in the form yourself.')
            : result.kind === 'failed'
              ? // the real reason, to make the problem easier to find
                t('Could not read the receipt ({{value}}). Fill in the form yourself.', { value: result.reason.slice(0, 80) })
              : t('Reading receipts does not work on this phone. Fill in the form yourself.'),
        );
        return { uri, recognition: result.kind === 'failed' ? { amount: null, date: null, vendor: null, status: 'Failed' } : null };
      }
      const texts = result.texts;
      const guess = parseReceipt(texts, lookups.vendors);
      const { updates, filled } = valuesFromReceipt(
        getValues(),
        guess,
        lookups.vendors,
        today,
        (date) => validateExpenseDate(date, today) === true,
        (number) => RECEIPT_NUMBER.test(number),
      );
      for (const [field, value] of Object.entries(updates) as [keyof ExpenseFormValues, string][]) {
        setValue(field, value, { shouldValidate: formState.isSubmitted });
      }
      if (updates.category) applyDefaultRate(updates.category);
      const found = guess.amount !== null || guess.date !== null || guess.vendorId !== null;
      setRecognized(
        filled.length > 0
          ? t('Filled in from the receipt: {{value}}. Check it.', { value: filled.join(', ') })
          : found
            ? t('The receipt was read, but the form was already filled in, so nothing changed.')
            : texts.join('').trim() === ''
              ? t('No text found in the photo. Take it closer and in better light, or fill in the form yourself.')
              : t('Could not read the receipt. Fill in the form yourself.'),
      );
      return {
        uri,
        recognition: {
          amount: guess.amount,
          date: guess.date,
          vendor: guess.vendorText,
          status: found ? 'Recognized' : 'Failed',
        },
      };
    } finally {
      setRecognizing(false);
    }
  }

  async function addPhoto(source: 'camera' | 'library') {
    try {
      const uri = await pickReceiptPhoto(source);
      if (uri) setPhoto(await recognize(uri));
    } catch (e) {
      if (e instanceof CameraPermissionError) {
        const open = await confirm({
          title: t('The camera is not allowed'),
          text: t('Allow it in Settings → Apps → ExpenseFlow → Permissions.'),
          confirmLabel: t('Open settings'),
        });
        if (open) void Linking.openSettings();
        return;
      }
      // E.g. the camera is not available: without a message the button would seem broken.
      toast(
        source === 'camera'
          ? t('The camera cannot be reached. Try again or choose a photo from the gallery.')
          : t('Could not open the photo. Choose another one.'),
        'danger',
      );
    }
  }

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const expenseCategory = categoryValues.find((c) => c === v.category);
    const documentType = documentTypeValues.find((d) => d === v.documentType);
    if (!expenseCategory || !documentType) return;
    try {
      await onSubmit(
        {
          vendorId: Number(v.vendorId),
          projectId: Number(v.projectId),
          expenseDate: v.expenseDate.trim(),
          amount: parseAmount(v.amount) ?? 0,
          vatRate: Number(v.vatRate),
          vatAmount: null, // the server calculates VAT
          category: expenseCategory,
          documentType,
          buyerNamed: v.buyerNamed === 'yes',
          description: v.description.trim(),
          participants: expenseCategory === 'ClientEntertainment' ? v.participants.trim() : null,
          receiptNumber: v.receiptNumber.trim().toUpperCase(),
        },
        photo,
      );
    } catch (e) {
      if (e instanceof ApiError) {
        // Field errors are shown next to the fields, others (e.g. 409) at the top of the form.
        let attached = false;
        for (const [field, messages] of Object.entries(e.fieldErrors)) {
          if (isFormField(field)) {
            setError(field, { type: 'server', message: messages.join(' ') });
            attached = true;
          }
        }
        if (!attached) setFormError(e.message);
      } else {
        setFormError(errorMessage(e));
      }
    }
  });

  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields.
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <PageHeader title={title} back={back} subtitle={subtitle} />
      <ScrollView contentContainerStyle={[common.content, styles.content]} keyboardShouldPersistTaps="handled">
        {header}
        {formError && (
          <Notice text={formError} />
        )}

        <AmountField
          control={control}
          name="amount"
          label={t('Amount incl. VAT *')}
          hint={t('E.g. 12.40')}
          rules={{
            required: t('Enter the amount.'),
            pattern: { value: AMOUNT, message: t('The amount is a number, e.g. 12.40.') },
            validate: (value) => {
              const amount = parseAmount(value);
              return (amount !== null && amount >= 0.01 && amount <= 100000) || t('The amount must be between €0.01 and €100,000.');
            },
          }}
        />

        {existingReceipts < MAX_RECEIPTS && (
          <ReceiptPhoto
            photo={photo?.uri ?? null}
            existing={existingReceipts}
            recognizing={recognizing}
            recognized={recognized}
            onPick={(source) => void addPhoto(source)}
            onRemove={() => {
              setPhoto(null);
              setRecognized(null);
            }}
          />
        )}

        <Text style={styles.groupTitle}>{t('What and for whom')}</Text>
        <FormCard>
          <SelectField control={control} name="vendorId" label={t('Vendor *')} options={vendorOptions} rules={{ required: t('Choose a vendor.') }} />
          <SelectField control={control} name="projectId" label={t('Project *')} options={projectOptions} rules={{ required: t('Choose a project.') }} />
          <SelectField
            control={control}
            name="category"
            label={t('Category *')}
            options={categoryOptions}
            onSelected={applyDefaultRate}
            rules={{ required: t('Choose a category.') }}
          />
          <TextField
            control={control}
            name="expenseDate"
            label={t('Date *')}
            hint={t('As YYYY-MM-DD')}
            rules={{ validate: (value) => (originalDate !== undefined && value.trim() === originalDate) || validateExpenseDate(value, today) }}
            input={{ keyboardType: 'numbers-and-punctuation', placeholder: today }}
          />
          {/* The most common dates in one tap: a receipt is usually submitted on the same or the next day. */}
          <View style={styles.quickDates}>
            <TextAction icon="today-outline" title={t('Today')} onPress={() => setValue('expenseDate', today, { shouldValidate: true })} />
            <TextAction icon="time-outline" title={t('Yesterday')} onPress={() => setValue('expenseDate', addDays(today, -1), { shouldValidate: true })} />
          </View>
        </FormCard>

        <Text style={styles.groupTitle}>{t('Document')}</Text>
        <FormCard>
          <SelectField control={control} name="documentType" label={t('Document type *')} options={documentOptions} rules={{ required: true }} />
          <TextField
            control={control}
            name="receiptNumber"
            label={t('Document no. *')}
            rules={{
              required: t('Enter the document number.'),
              validate: (value) =>
                RECEIPT_NUMBER.test(value.trim().toUpperCase()) || t('Document no.: 3–30 letters, digits, "-" or "/".'),
            }}
            input={{ autoCapitalize: 'characters', placeholder: t('E.g. 190/098') }}
          />
          <SelectField control={control} name="vatRate" label={t('VAT rate *')} options={rateOptions} rules={{ required: true }} />
        </FormCard>

        <Text style={styles.groupTitle}>{t('Description')}</Text>
        <FormCard>
          <TextField
            control={control}
            name="description"
            label={t('What you bought and why *')}
            rules={{
              required: t('Enter a description.'),
              // The length without spaces at the ends, as on the server.
              validate: (value) => {
                const length = value.trim().length;
                return (length >= 5 && length <= 300) || t('The description must be 5 to 300 characters long.');
              },
            }}
            // A limit of 300 characters, as on the server.
            input={{ multiline: true, maxLength: 300, placeholder: t('E.g. fuel for a trip to Vilnius') }}
          />
          {category === 'ClientEntertainment' && (
            <TextField
              control={control}
              name="participants"
              label={t('Participants and purpose *')}
              hint={t('Who took part and what the meeting was about.')}
              rules={{ validate: (value) => value.trim().length >= 5 || t('Enter the participants and the purpose.') }}
              input={{ multiline: true, maxLength: 300 }}
            />
          )}
        </FormCard>

        {/* The form is long, so an error at the top could go unnoticed. */}
        {Object.keys(formState.errors).length > 0 && (
          <Text style={common.error} accessibilityLiveRegion="polite">
            {t('Check the marked fields.')}
          </Text>
        )}
      </ScrollView>

      {/* The main button is fixed at the bottom, so nobody has to look for it under a long form. */}
      <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
        <Button title={submitTitle} onPress={() => void submit()} busy={formState.isSubmitting} />
      </View>
    </KeyboardAvoidingView>
  );
}

interface ReceiptPhotoProps {
  photo: string | null;
  /** How many documents the expense already has (when correcting). */
  existing: number;
  /** ML Kit is reading the receipt right now. */
  recognizing: boolean;
  /** The recognition result for the person (what was filled in) or null. */
  recognized: string | null;
  onPick: (source: 'camera' | 'library') => void;
  onRemove: () => void;
}

/** The receipt photo: an invitation to take one, or a thumbnail with actions. */
function ReceiptPhoto({ photo, existing, recognizing, recognized, onPick, onRemove }: ReceiptPhotoProps) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  if (photo) {
    return (
      <View style={styles.photoRow}>
        <Image source={{ uri: photo }} style={styles.thumb} resizeMode="cover" accessibilityLabel={t('Photo of the receipt')} />
        <View style={styles.photoText}>
          {recognizing ? (
            <View style={styles.recognizing} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={type.strong}>{t('Reading the receipt…')}</Text>
            </View>
          ) : (
            <Text style={type.strong}>{t('The photo is ready')}</Text>
          )}
          <Text style={type.meta} accessibilityLiveRegion="polite">
            {recognized ?? t('It will be added to the expense.')}
          </Text>
          <View style={styles.photoActions}>
            <TextAction icon="camera-outline" title={t('Again')} onPress={() => onPick('camera')} />
            <TextAction icon="trash-outline" title={t('Remove')} onPress={onRemove} />
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.photoEmpty}>
      <View style={styles.photoIcon}>
        <Ionicons name="receipt-outline" size={24} color={colors.primaryText} />
      </View>
      <View style={styles.photoText}>
        {existing > 0 ? (
          <>
            <Text style={type.strong}>{t('Add one more document')}</Text>
            <Text style={type.meta}>{t('Already added: {{existing}}. The new photo will be added to them.', { existing })}</Text>
          </>
        ) : (
          <>
            <Text style={type.strong}>{t('Add a photo of the receipt')}</Text>
            <Text style={type.meta}>{t('Without a document your manager cannot approve the expense.')}</Text>
          </>
        )}
        <View style={styles.photoActions}>
          <TextAction icon="camera-outline" title={t('Take a photo')} onPress={() => onPick('camera')} />
          <TextAction icon="images-outline" title={t('Gallery')} onPress={() => onPick('library')} />
        </View>
      </View>
    </View>
  );
}

function TextAction({ icon, title, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={title} style={styles.textAction}>
      <Ionicons name={icon} size={18} color={colors.primaryText} />
      <Text style={styles.textActionLabel}>{title}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: 20, paddingBottom: 28, gap: 18 },
  groupTitle: { fontSize: 18, fontWeight: '700', color: t.colors.textStrong, marginTop: 6 },
  photoEmpty: {
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: t.colors.primaryLine,
    backgroundColor: t.colors.surface,
  },
  photoRow: { flexDirection: 'row', gap: 16, paddingVertical: 4 },
  photoIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 72, height: 96, borderRadius: 10, backgroundColor: t.colors.surface2 },
  photoText: { flex: 1, gap: 3 },
  recognizing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quickDates: { flexDirection: 'row', gap: 24, marginTop: -4 },
  photoActions: { flexDirection: 'row', gap: 18, marginTop: 8 },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textActionLabel: { color: t.colors.primaryText, fontWeight: '600', fontSize: 15 },
  bar: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: t.colors.surface, borderTopWidth: 1, borderTopColor: t.colors.border },
}));
