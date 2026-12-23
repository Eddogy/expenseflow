import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { useController, type FieldValues, type UseControllerProps } from 'react-hook-form';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

// Formos laukai su React Hook Form (useController).

/** Susijusių laukų grupė. */
export function FormCard({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.card}>{children}</View>;
}

type TextFieldProps<T extends FieldValues> = UseControllerProps<T> & {
  label: string;
  /** Pagalbinis tekstas po reikšme (pvz., formatas); klaidos atveju jį pakeičia klaida. */
  hint?: string;
  input?: Pick<
    TextInputProps,
    'keyboardType' | 'autoCapitalize' | 'secureTextEntry' | 'autoComplete' | 'multiline' | 'maxLength' | 'placeholder'
  >;
};

/** Teksto laukas: pavadinimas virš reikšmės, klaida po ja. */
export function TextField<T extends FieldValues>({ label, hint, input, ...controller }: TextFieldProps<T>) {
  const { colors, type, scheme } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const [focused, setFocused] = useState(false);
  const isPassword = input?.secureTextEntry === true;
  const [hidden, setHidden] = useState(true);
  const error = fieldState.error?.message;
  return (
    <View style={styles.row}>
      <Text style={[type.label, focused && styles.labelFocused, error ? styles.labelError : undefined]}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputFocused, error ? styles.inputError : undefined]}>
        <TextInput
          style={[styles.input, input?.multiline && styles.multiline]}
          value={String(field.value ?? '')}
          onChangeText={field.onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            field.onBlur();
          }}
          accessibilityLabel={label.replace(/\s*\*$/, '')}
          placeholderTextColor={colors.placeholder}
          // Žymeklis ir pažymėjimas – temos spalvomis (numatytoji – Android mėlyna).
          cursorColor={colors.accent}
          selectionHandleColor={colors.accent}
          selectionColor={Platform.OS === 'ios' ? colors.primary : colors.primaryLine}
          keyboardAppearance={scheme}
          {...input}
          secureTextEntry={isPassword && hidden}
        />
        {isPassword && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Rodyti slaptažodį' : 'Slėpti slaptažodį'}
          >
            {/* Akutė – kai slaptažodis paslėptas (paspaudus bus parodytas), perbraukta – kai matomas. */}
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={colors.muted} />
          </Pressable>
        )}
      </View>
      <FieldFooter error={error} hint={hint} />
    </View>
  );
}

/** Klaida (jei yra) arba pagalbinis tekstas po lauku. */
function FieldFooter({ error, hint }: { error?: string; hint?: string }) {
  const { type } = useTheme();
  const styles = useStyles();
  if (error) {
    return (
      // Gyvas regionas: TalkBack paskelbia klaidą, kai ji atsiranda.
      <Text style={styles.error} accessibilityLiveRegion="polite">
        {error}
      </Text>
    );
  }
  return hint ? <Text style={type.meta}>{hint}</Text> : null;
}

type AmountFieldProps<T extends FieldValues> = UseControllerProps<T> & { label: string; hint?: string };

/** Suma – didžiausias formos elementas, nes žmogus pirmiausia galvoja „kiek“. */
export function AmountField<T extends FieldValues>({ label, hint, ...controller }: AmountFieldProps<T>) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const error = fieldState.error?.message;
  return (
    <View style={styles.amount}>
      <Text style={type.label}>{label}</Text>
      <View style={styles.amountRow}>
        <TextInput
          style={styles.amountInput}
          value={String(field.value ?? '')}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          keyboardType="decimal-pad"
          placeholder="0,00"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={label.replace(/\s*\*$/, '')}
          cursorColor={colors.accent}
          selectionColor={Platform.OS === 'ios' ? colors.primary : colors.primaryLine}
          maxLength={10}
        />
        <Text style={styles.amountCurrency}>€</Text>
      </View>
      <FieldFooter error={error} hint={hint} />
    </View>
  );
}

export interface Option {
  value: string;
  label: string;
}

type SelectFieldProps<T extends FieldValues> = UseControllerProps<T> & {
  label: string;
  options: readonly Option[];
  /** Iškviečiama pasirinkus (pvz., numatytasis PVM tarifas pagal kategoriją). */
  onSelected?: (value: string) => void;
};

/** Pasirinkimas iš sąrašo (pardavėjas, projektas, kategorija): React Native neturi <select>, todėl – langas su sąrašu. */
export function SelectField<T extends FieldValues>({ label, options, onSelected, ...controller }: SelectFieldProps<T>) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === field.value);
  // Be žvaigždutės garsiniam pavadinimui (TalkBack neturi skaityti „žvaigždutė“).
  const spoken = label.replace(/\s*\*$/, '');
  const error = fieldState.error?.message;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        // Su pavadinimu be pasirinktos reikšmės TalkBack neperskaitytų, kas jau pasirinkta.
        accessibilityLabel={`${spoken}: ${selected?.label ?? 'nepasirinkta'}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
      >
        <Text style={[type.label, error ? styles.labelError : undefined]}>{label}</Text>
        <View style={[styles.inputWrap, error ? styles.inputError : undefined]}>
          <Text style={[styles.selectText, !selected && styles.placeholder]} numberOfLines={1}>
            {selected?.label ?? 'Pasirinkite'}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </View>
        <FieldFooter error={error} />
      </Pressable>
      {/* Modal – atskiras langas per visą ekraną: savas SafeAreaProvider, kad atitraukimai būtų skaičiuojami jam. */}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <SafeAreaProvider>
          <OptionList
            label={spoken}
            options={options}
            selected={field.value}
            onClose={() => setOpen(false)}
            onPick={(value) => {
              field.onChange(value);
              onSelected?.(value);
              setOpen(false);
            }}
          />
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

interface OptionListProps {
  label: string;
  options: readonly Option[];
  selected: unknown;
  onClose: () => void;
  onPick: (value: string) => void;
}

/** Be diakritikų ir didžiųjų raidžių: „sviezia“ randa „Šviežia lentyna“. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Ilgiems sąrašams (pardavėjai, projektai) rodoma paieška; trumpiems (PVM tarifas) jos nereikia.
const SEARCH_FROM = 8;

function OptionList({ label, options, selected, onClose, onPick }: OptionListProps) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const shown = search.trim() ? options.filter((o) => plain(o.label).includes(plain(search.trim()))) : options;
  return (
    <View style={styles.modal}>
      {/* Antraštė – po būsenos juosta, o ne po ja; sąrašo pabaiga – virš navigacijos juostos. */}
      <View style={[styles.modalHeader, { paddingTop: 14 + insets.top }]}>
        <Text style={type.title}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Uždaryti" onPress={onClose} hitSlop={10} style={styles.closeButton}>
          <Ionicons name="close" size={22} color={colors.textStrong} />
        </Pressable>
      </View>
      {options.length >= SEARCH_FROM && (
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Ieškoti"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Ieškoti sąraše"
            cursorColor={colors.accent}
            autoCorrect={false}
          />
        </View>
      )}
      <FlatList
        data={shown}
        keyExtractor={(o) => o.value}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.noResults}>Nieko nerasta.</Text>}
        contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}
        renderItem={({ item }) => {
          const isSelected = item.value === selected;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [styles.option, isSelected && styles.optionSelected, pressed && styles.pressed]}
              onPress={() => onPick(item.value)}
            >
              <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{item.label}</Text>
              {isSelected && <Ionicons name="checkmark" size={22} color={colors.accent} />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: 16 },
  row: { gap: 6 },
  pressed: { opacity: 0.7 },
  // Apatinė linija kontrastinga (≥ 3:1), aukštis ≥ 48 – patogu pirštu.
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.colors.inputLine,
    borderBottomColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  inputFocused: { borderColor: t.colors.accent, borderBottomColor: t.colors.accent },
  inputError: { borderColor: t.colors.danger, borderBottomColor: t.colors.danger },
  labelFocused: { color: t.colors.primaryText },
  labelError: { color: t.colors.danger },
  input: { flex: 1, fontSize: 16, color: t.colors.textStrong, paddingVertical: 12, paddingHorizontal: 0 },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  selectText: { flex: 1, fontSize: 16, color: t.colors.textStrong, paddingVertical: 12 },
  placeholder: { color: t.colors.placeholder },
  error: { color: t.colors.danger, fontSize: 13, fontWeight: '500' },
  amount: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  amountInput: {
    fontSize: 48,
    fontWeight: '700',
    letterSpacing: -1,
    color: t.colors.textStrong,
    padding: 0,
    minWidth: 110,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  amountCurrency: { fontSize: 28, fontWeight: '600', color: t.colors.muted },
  modal: { flex: 1, backgroundColor: t.colors.bg },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: t.colors.bg,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  searchInput: { flex: 1, fontSize: 16, color: t.colors.textStrong, padding: 0 },
  noResults: { color: t.colors.muted, textAlign: 'center', padding: 24 },
  closeButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.borderStrong,
    backgroundColor: t.colors.surface,
  },
  optionSelected: { backgroundColor: t.colors.primarySoft },
  optionText: { flex: 1, color: t.colors.text, fontSize: 16 },
  optionTextSelected: { fontWeight: '600', color: t.colors.textStrong },
}));
