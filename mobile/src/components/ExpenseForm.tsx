// Bendra išlaidos forma naujai išlaidai ir taisymui; ką daryti pateikus, sprendžia ekranas.
import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, errorMessage } from '@/api/errors';
import type { DocumentType, ExpenseCategory, ExpenseFormLookups } from '@/api/types';
import type { ReceiptPhoto as Photo } from '@/api/upload';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { AmountField, FormCard, SelectField, TextField, type Option } from '@/components/FormFields';
import { Notice } from '@/components/Notice';
import { PageHeader } from '@/components/PageHeader';
import { valuesFromReceipt, type ExpenseFormValues, type ExpenseRequest } from '@/lib/expenseForm';
import { addDays, AMOUNT, parseAmount, RECEIPT_NUMBER, validateExpenseDate } from '@/lib/format';
import { categoryLabels, documentLabels } from '@/lib/labels';
import { CameraPermissionError, pickReceiptPhoto } from '@/lib/photo';
import { parseReceipt } from '@/lib/receiptParser';
import { canRecognizeText, recognizeText } from '@/lib/textRecognition';
import { makeStyles, useTheme } from '@/theme';

/** Vienai išlaidai – ne daugiau kaip 5 dokumentai (taip pat tikrina serveris). */
const MAX_RECEIPTS = 5;

// Serverio klaidų laukų vardai, kuriuos galime parodyti prie formos laukų.
const fieldNames: readonly (keyof ExpenseFormValues)[] = [
  'expenseDate', 'vendorId', 'projectId', 'category', 'amount', 'vatRate', 'documentType', 'receiptNumber', 'description', 'participants',
];
const isFormField = (name: string): name is keyof ExpenseFormValues => (fieldNames as readonly string[]).includes(name);

const categories = Object.keys(categoryLabels) as ExpenseCategory[];
const documentTypes = Object.keys(documentLabels) as DocumentType[];

interface ExpenseFormProps {
  /** Ekrano pavadinimas tamsioje juostoje ir grįžimo nuorodos tekstas. */
  title: string;
  back: string;
  /** Trumpas paaiškinimas juostoje po pavadinimu (pvz., kodėl vadovas atmetė). */
  subtitle?: string;
  lookups: ExpenseFormLookups;
  defaultValues: ExpenseFormValues;
  /** „Šiandien“ Lietuvos laiku – nuo jo skaičiuojamos datos ribos ir mygtukai „Šiandien“ / „Vakar“. */
  today: string;
  submitTitle: string;
  /** Taisant – jau išsaugota data: jai 90 dienų riba netaikoma (kaip ir serveryje). */
  originalDate?: string;
  /** Kiek dokumentų jau pridėta (taisant): nuo to priklauso tekstas ir ar dar galima pridėti. */
  existingReceipts?: number;
  /** Turinys formos viršuje, pvz., kodėl vadovas atmetė. */
  header?: ReactNode;
  /** Siunčia į serverį; nepavykus meta klaidą – forma parodo ją prie laukų arba viršuje. */
  onSubmit: (request: ExpenseRequest, photo: Photo | null) => Promise<void>;
}

export function ExpenseForm({ title, back, subtitle, lookups, defaultValues, today, submitTitle, originalDate, existingReceipts = 0, header, onSubmit }: ExpenseFormProps) {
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
  const categoryOptions: Option[] = categories.map((c) => ({ value: c, label: categoryLabels[c] }));
  const documentOptions: Option[] = documentTypes.map((d) => ({ value: d, label: documentLabels[d] }));
  const rateOptions: Option[] = lookups.vatRates.map((r) => ({ value: String(r), label: `${r} %` }));

  /** R13: numatytasis PVM tarifas pagal kategoriją (apgyvendinimui – 12 %). */
  function applyDefaultRate(value: string) {
    const rate = lookups.categories.find((c) => c.category === value)?.defaultVatRate;
    if (rate !== undefined) setValue('vatRate', String(rate));
  }

  /**
   * FR-14: ML Kit perskaito čekio tekstą, o forma užpildo tik tuščius laukus.
   * Žmogus viską mato ir gali pataisyti.
   */
  async function recognize(uri: string): Promise<Photo> {
    if (!canRecognizeText()) return { uri, recognition: null }; // Expo Go ar telefonas be Google Play paslaugų
    setRecognizing(true);
    setRecognized(null);
    try {
      const result = await recognizeText(uri);
      if (result.kind !== 'text') {
        // Tiksliai pasakome, kodėl nepavyko, kad neatrodytų, jog kalta nuotrauka.
        setRecognized(
          result.kind === 'modelLoading'
            ? 'Telefonas dar atsisiunčia čekio atpažinimo modelį – po minutės spauskite „Iš naujo“. Kol kas užpildykite laukus patys.'
            : result.kind === 'failed'
              ? // tikroji priežastis, kad būtų lengviau išsiaiškinti
                `Čekio perskaityti nepavyko (${result.reason.slice(0, 80)}). Užpildykite laukus patys.`
              : 'Čekio atpažinimas šiame telefone neveikia – užpildykite laukus patys.',
        );
        return { uri, recognition: result.kind === 'failed' ? { amount: null, date: null, vendor: null, status: 'Nepavyko' } : null };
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
          ? `Iš čekio užpildyta: ${filled.join(', ')}. Patikrinkite.`
          : found
            ? 'Čekis perskaitytas, bet laukai jau užpildyti – nieko nekeitėme.'
            : texts.join('').trim() === ''
              ? 'Nuotraukoje teksto nerasta – nufotografuokite čekį arčiau ir ryškiau arba užpildykite laukus patys.'
              : 'Čekio perskaityti nepavyko – užpildykite laukus patys.',
      );
      return {
        uri,
        recognition: {
          amount: guess.amount,
          date: guess.date,
          vendor: guess.vendorText,
          status: found ? 'Atpazinta' : 'Nepavyko',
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
          title: 'Kamera neleidžiama',
          text: 'Leiskite naudoti kamerą: Nustatymai → Programos → ExpenseFlow → Leidimai.',
          confirmLabel: 'Atidaryti nustatymus',
        });
        if (open) void Linking.openSettings();
        return;
      }
      // Pvz., kamera nepasiekiama – be pranešimo mygtukas atrodytų neveikiantis.
      toast(
        source === 'camera'
          ? 'Kamera nepasiekiama. Pabandykite dar kartą arba pasirinkite nuotrauką iš galerijos.'
          : 'Nuotraukos atidaryti nepavyko. Pasirinkite kitą nuotrauką.',
        'danger',
      );
    }
  }

  const submit = handleSubmit(async (v) => {
    setFormError(null);
    const expenseCategory = categories.find((c) => c === v.category);
    const documentType = documentTypes.find((d) => d === v.documentType);
    if (!expenseCategory || !documentType) return;
    try {
      await onSubmit(
        {
          vendorId: Number(v.vendorId),
          projectId: Number(v.projectId),
          expenseDate: v.expenseDate.trim(),
          amount: parseAmount(v.amount) ?? 0,
          vatRate: Number(v.vatRate),
          vatAmount: null, // PVM apskaičiuoja serveris (R13)
          category: expenseCategory,
          documentType,
          description: v.description.trim(),
          participants: expenseCategory === 'Reprezentacija' ? v.participants.trim() : null,
          receiptNumber: v.receiptNumber.trim().toUpperCase(),
        },
        photo,
      );
    } catch (e) {
      if (e instanceof ApiError) {
        // Laukų klaidos rodomos prie laukų, kitos (pvz., 409) – formos viršuje.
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
    // „padding“ ir Android'e: nuo Android 15 langas su klaviatūra nebemažėja, todėl ji uždengtų laukus.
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
          label="Suma su PVM *"
          hint="Pvz., 12,40"
          rules={{
            required: 'Suma privaloma.',
            pattern: { value: AMOUNT, message: 'Suma – skaičius, pvz., 12,40.' },
            validate: (value) => {
              const amount = parseAmount(value);
              return (amount !== null && amount >= 0.01 && amount <= 100000) || 'Suma turi būti nuo 0,01 iki 100 000 €.';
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

        <Text style={styles.groupTitle}>Kas ir kam</Text>
        <FormCard>
          <SelectField control={control} name="vendorId" label="Pardavėjas *" options={vendorOptions} rules={{ required: 'Pasirinkite pardavėją.' }} />
          <SelectField control={control} name="projectId" label="Projektas *" options={projectOptions} rules={{ required: 'Pasirinkite projektą.' }} />
          <SelectField
            control={control}
            name="category"
            label="Kategorija *"
            options={categoryOptions}
            onSelected={applyDefaultRate}
            rules={{ required: 'Pasirinkite kategoriją.' }}
          />
          <TextField
            control={control}
            name="expenseDate"
            label="Data *"
            hint="Formatas MMMM-MM-DD"
            rules={{ validate: (value) => (originalDate !== undefined && value.trim() === originalDate) || validateExpenseDate(value, today) }}
            input={{ keyboardType: 'numbers-and-punctuation', placeholder: today }}
          />
          {/* Dažniausios datos vienu paspaudimu: čekį dažniausiai pateikia tą pačią ar kitą dieną. */}
          <View style={styles.quickDates}>
            <TextAction icon="today-outline" title="Šiandien" onPress={() => setValue('expenseDate', today, { shouldValidate: true })} />
            <TextAction icon="time-outline" title="Vakar" onPress={() => setValue('expenseDate', addDays(today, -1), { shouldValidate: true })} />
          </View>
        </FormCard>

        <Text style={styles.groupTitle}>Dokumentas</Text>
        <FormCard>
          <SelectField control={control} name="documentType" label="Dokumento tipas *" options={documentOptions} rules={{ required: true }} />
          <TextField
            control={control}
            name="receiptNumber"
            label="Dokumento Nr. *"
            rules={{
              required: 'Dokumento Nr. privalomas.',
              validate: (value) =>
                RECEIPT_NUMBER.test(value.trim().toUpperCase()) || 'Dokumento Nr.: 3–30 raidžių, skaitmenų, „-“ arba „/“.',
            }}
            input={{ autoCapitalize: 'characters', placeholder: 'Pvz., CK-2026-0412' }}
          />
          <SelectField control={control} name="vatRate" label="PVM tarifas *" options={rateOptions} rules={{ required: true }} />
        </FormCard>

        <Text style={styles.groupTitle}>Aprašymas</Text>
        <FormCard>
          <TextField
            control={control}
            name="description"
            label="Ką pirkote ir kodėl *"
            rules={{
              required: 'Aprašymas privalomas.',
              // Ilgis – be tarpų kraštuose, kaip serveryje.
              validate: (value) => {
                const length = value.trim().length;
                return (length >= 5 && length <= 300) || 'Aprašymas – nuo 5 iki 300 simbolių.';
              },
            }}
            // 300 simbolių riba, kaip serveryje.
            input={{ multiline: true, maxLength: 300, placeholder: 'Pvz., kuras komandiruotei į Vilnių' }}
          />
          {category === 'Reprezentacija' && (
            <TextField
              control={control}
              name="participants"
              label="Dalyviai ir tikslas *"
              hint="Kas dalyvavo ir koks susitikimo tikslas."
              rules={{ validate: (value) => value.trim().length >= 5 || 'Nurodykite dalyvius ir tikslą.' }}
              input={{ multiline: true, maxLength: 300 }}
            />
          )}
        </FormCard>

        {/* Forma ilga, todėl klaida viršuje galėtų likti nepastebėta. */}
        {Object.keys(formState.errors).length > 0 && (
          <Text style={common.error} accessibilityLiveRegion="polite">
            Patikrinkite pažymėtus laukus.
          </Text>
        )}
      </ScrollView>

      {/* Pagrindinis mygtukas pritvirtintas apačioje, kad nereikėtų jo ieškoti po ilga forma. */}
      <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
        <Button title={submitTitle} onPress={() => void submit()} busy={formState.isSubmitting} />
      </View>
    </KeyboardAvoidingView>
  );
}

interface ReceiptPhotoProps {
  photo: string | null;
  /** Kiek dokumentų išlaidoje jau yra (taisant). */
  existing: number;
  /** ML Kit dabar skaito čekį. */
  recognizing: boolean;
  /** Atpažinimo rezultatas žmogui (kas užpildyta) arba null. */
  recognized: string | null;
  onPick: (source: 'camera' | 'library') => void;
  onRemove: () => void;
}

/** Čekio nuotrauka: be jos – kvietimas nufotografuoti; su ja – miniatiūra ir veiksmai. */
function ReceiptPhoto({ photo, existing, recognizing, recognized, onPick, onRemove }: ReceiptPhotoProps) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  if (photo) {
    return (
      <View style={styles.photoRow}>
        <Image source={{ uri: photo }} style={styles.thumb} resizeMode="cover" accessibilityLabel="Čekio nuotrauka" />
        <View style={styles.photoText}>
          {recognizing ? (
            <View style={styles.recognizing} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={type.strong}>Skaitomas čekis…</Text>
            </View>
          ) : (
            <Text style={type.strong}>Nuotrauka paruošta</Text>
          )}
          <Text style={type.meta} accessibilityLiveRegion="polite">
            {recognized ?? 'Bus pridėta prie išlaidos.'}
          </Text>
          <View style={styles.photoActions}>
            <TextAction icon="camera-outline" title="Iš naujo" onPress={() => onPick('camera')} />
            <TextAction icon="trash-outline" title="Pašalinti" onPress={onRemove} />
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
            <Text style={type.strong}>Pridėti dar vieną dokumentą</Text>
            <Text style={type.meta}>Jau pridėta: {existing}. Nauja nuotrauka bus pridėta prie jų.</Text>
          </>
        ) : (
          <>
            <Text style={type.strong}>Pridėkite čekio nuotrauką</Text>
            <Text style={type.meta}>Be dokumento vadovas negalės patvirtinti išlaidos.</Text>
          </>
        )}
        <View style={styles.photoActions}>
          <TextAction icon="camera-outline" title="Fotografuoti" onPress={() => onPick('camera')} />
          <TextAction icon="images-outline" title="Galerija" onPress={() => onPick('library')} />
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
