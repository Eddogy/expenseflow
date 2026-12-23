import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { useController, type FieldValues, type UseControllerProps } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

// Form fields for React Hook Form (useController).

/** A group of related fields. */
export function FormCard({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.card}>{children}</View>;
}

type TextFieldProps<T extends FieldValues> = UseControllerProps<T> & {
  label: string;
  /** Help under the value (e.g. the format); an error takes its place. */
  hint?: string;
  input?: Pick<
    TextInputProps,
    'keyboardType' | 'autoCapitalize' | 'secureTextEntry' | 'autoComplete' | 'multiline' | 'maxLength' | 'placeholder'
  >;
};

/** A text field: label above the value, error below it. */
export function TextField<T extends FieldValues>({ label, hint, input, ...controller }: TextFieldProps<T>) {
  const { t } = useTranslation();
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
          // The cursor and the selection use the theme colours (the default is Android blue).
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
            accessibilityLabel={hidden ? t('Show password') : t('Hide password')}
          >
            {/* An eye while the password is hidden (a tap will show it), a crossed-out eye while it is visible. */}
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={colors.muted} />
          </Pressable>
        )}
      </View>
      <FieldFooter error={error} hint={hint} />
    </View>
  );
}

/** The error, if any, or the help text under the field. */
function FieldFooter({ error, hint }: { error?: string; hint?: string }) {
  const { type } = useTheme();
  const styles = useStyles();
  if (error) {
    return (
      // A live region: TalkBack reads the error out when it appears.
      <Text style={styles.error} accessibilityLiveRegion="polite">
        {error}
      </Text>
    );
  }
  return hint ? <Text style={type.meta}>{hint}</Text> : null;
}

type AmountFieldProps<T extends FieldValues> = UseControllerProps<T> & { label: string; hint?: string };

/** The amount is the largest element of the form, because "how much" is what people think of first. */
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
  /** Called after a choice (e.g. the default VAT rate of the category). */
  onSelected?: (value: string) => void;
};

/** Choosing from a list (vendor, project, category). React Native has no <select>, so it is a window with a list. */
export function SelectField<T extends FieldValues>({ label, options, onSelected, ...controller }: SelectFieldProps<T>) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === field.value);
  // The spoken label has no asterisk (TalkBack must not read "asterisk").
  const spoken = label.replace(/\s*\*$/, '');
  const error = fieldState.error?.message;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        // With the label alone, TalkBack would not say what is already chosen.
        accessibilityLabel={`${spoken}: ${selected?.label ?? 'nepasirinkta'}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
      >
        <Text style={[type.label, error ? styles.labelError : undefined]}>{label}</Text>
        <View style={[styles.inputWrap, error ? styles.inputError : undefined]}>
          <Text style={[styles.selectText, !selected && styles.placeholder]} numberOfLines={1}>
            {selected?.label ?? t('Choose')}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </View>
        <FieldFooter error={error} />
      </Pressable>
      {/* A Modal is a separate full-screen window: it needs its own SafeAreaProvider to get the right insets. */}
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

/** Without diacritics and capitals: "sviezia" finds "Šviežia lentyna". */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Long lists (vendors, projects) have a search; short ones (VAT rate) do not need it.
const SEARCH_FROM = 8;

function OptionList({ label, options, selected, onClose, onPick }: OptionListProps) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const shown = search.trim() ? options.filter((o) => plain(o.label).includes(plain(search.trim()))) : options;
  return (
    <View style={styles.modal}>
      {/* The title starts below the status bar, and the list ends above the navigation bar. */}
      <View style={[styles.modalHeader, { paddingTop: 14 + insets.top }]}>
        <Text style={type.title}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose} hitSlop={10} style={styles.closeButton}>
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
            placeholder={t('Search')}
            placeholderTextColor={colors.placeholder}
            accessibilityLabel={t('Search the list')}
            cursorColor={colors.accent}
            autoCorrect={false}
          />
        </View>
      )}
      <FlatList
        data={shown}
        keyExtractor={(o) => o.value}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.noResults}>{t('Nothing found.')}</Text>}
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
  // The bottom line has enough contrast (≥ 3:1), and a height ≥ 48 is easy to hit with a finger.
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
