// Form fields: a plain one, and the ones that work with React Hook Form (useController).
import { useState, type ReactNode } from 'react';
import { useController, type FieldPath, type FieldValues, type UseControllerProps } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Calendar } from './Calendar';
import { useFieldPlace } from './fieldPlaces';
import { Icon } from './Icon';
import { OptionList, type Option } from './OptionList';
import { Sheet } from './Sheet';

/** A sheet of paper with a few fields that belong together. */
export function FormSheet({ title, children }: { title: string; children: ReactNode }) {
  const { type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.sheet}>
      <Text style={type.section} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

interface LabelledProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  focused?: boolean;
  children: ReactNode;
}

/** The label above a field and, under it, an error or a hint. */
function Labelled({ label, required = false, error, hint, focused, children }: LabelledProps) {
  const { common, type } = useTheme();
  const styles = useStyles();
  const place = useFieldPlace(error, focused);
  return (
    // collapsable: Android would drop a View that only holds others, and then it could not be measured
    <View ref={place} collapsable={false} style={styles.field}>
      <Text style={type.label}>
        {label}
        {required && <Text style={styles.star}> *</Text>}
      </Text>
      {children}
      {error ? (
        // Read out as soon as it appears
        <Text style={common.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : (
        hint && <Text style={type.meta}>{hint}</Text>
      )}
    </View>
  );
}

type InputOptions = Pick<TextInputProps, 'keyboardType' | 'autoCapitalize' | 'autoCorrect' | 'secureTextEntry' | 'autoComplete' | 'multiline' | 'maxLength' | 'placeholder' | 'autoFocus' | 'returnKeyType' | 'onSubmitEditing'>;

interface PlainFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  required?: boolean;
  error?: string;
  /** Help under the field, e.g. the format; an error takes its place. */
  hint?: string;
  input?: InputOptions;
}

/** A text field that belongs to no form. */
export function PlainField({ label, value, onChange, onBlur, required, error, hint, input }: PlainFieldProps) {
  const { t } = useTranslation();
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const isPassword = input?.secureTextEntry === true;
  return (
    <Labelled label={label} required={required} error={error} hint={hint} focused={focused}>
      <View style={[styles.box, focused && styles.boxFocused, error ? styles.boxError : undefined]}>
        <TextInput
          style={[styles.input, input?.multiline && styles.multiline]}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          accessibilityLabel={label}
          placeholderTextColor={colors.placeholder}
          // Otherwise the cursor and the selection would be Android blue
          cursorColor={colors.accent}
          selectionHandleColor={colors.accent}
          selectionColor={colors.selection}
          keyboardAppearance={scheme}
          {...input}
          secureTextEntry={isPassword && hidden}
        />
        {isPassword && (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={12} accessibilityRole="button" accessibilityLabel={hidden ? t('Show password') : t('Hide password')}>
            {/* The icon says what a tap will do */}
            <Icon name={hidden ? 'eye' : 'eyeOff'} size={23} color={colors.muted} />
          </Pressable>
        )}
      </View>
    </Labelled>
  );
}

type TextFieldProps<T extends FieldValues, N extends FieldPath<T>> = UseControllerProps<T, N> &
  Pick<PlainFieldProps, 'label' | 'required' | 'hint' | 'input'> & {
    /** Called after typing, e.g. to clear a field that depended on this one. */
    onTyped?: () => void;
    /** Puts what was typed in order when the person leaves the field: "730" → "07:30". */
    tidy?: (text: string) => string;
  };

export function TextField<T extends FieldValues, N extends FieldPath<T>>({ label, required, hint, input, onTyped, tidy, ...controller }: TextFieldProps<T, N>) {
  const { field, fieldState } = useController(controller);
  const value = String(field.value ?? '');
  return (
    <PlainField
      label={label}
      required={required}
      hint={hint}
      input={input}
      value={value}
      error={fieldState.error?.message}
      onChange={(text) => {
        field.onChange(text);
        onTyped?.();
      }}
      onBlur={() => {
        const tidied = tidy?.(value) ?? value;
        if (tidied !== value) field.onChange(tidied);
        field.onBlur();
      }}
    />
  );
}

type SelectFieldProps<T extends FieldValues, N extends FieldPath<T>> = UseControllerProps<T, N> & {
  label: string;
  required?: boolean;
  hint?: string;
  options: readonly Option[];
  /** Called after a choice, e.g. to suggest the VAT rate of the category. */
  onSelected?: (value: string) => void;
  /** The last row of the list: what to do when the right one is not there. */
  other?: { label: string; onPress: () => void };
};

/** Choosing from a list. React Native has no <select>, so the list opens over the whole screen. */
export function SelectField<T extends FieldValues, N extends FieldPath<T>>({ label, required, hint, options, onSelected, other, ...controller }: SelectFieldProps<T, N>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === field.value);
  const error = fieldState.error?.message;
  return (
    <Labelled label={label} required={required} error={error} hint={hint}>
      <Pressable
        accessibilityRole="button"
        // The label alone would not say what is already chosen
        accessibilityLabel={`${label}: ${chosen?.label ?? t('not chosen')}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.box, error ? styles.boxError : undefined, pressed && styles.boxPressed]}
      >
        <Text style={[styles.chosen, !chosen && styles.empty]}>{chosen?.label ?? t('Choose')}</Text>
        <Icon name="chevronDown" size={18} color={colors.muted} />
      </Pressable>
      <OptionList
        open={open}
        label={label}
        options={options}
        chosen={String(field.value ?? '')}
        other={other}
        onClose={() => setOpen(false)}
        onChoose={(value) => {
          setOpen(false);
          field.onChange(value);
          onSelected?.(value);
        }}
      />
    </Labelled>
  );
}

type DateFieldProps<T extends FieldValues, N extends FieldPath<T>> = UseControllerProps<T, N> & {
  label: string;
  required?: boolean;
  /** Days outside these are shown but cannot be chosen. */
  min?: string;
  max: string;
};

/** A date, chosen in our own calendar: weeks start on Monday, and the date is always written 2026-11-19. */
export function DateField<T extends FieldValues, N extends FieldPath<T>>({ label, required, min, max, ...controller }: DateFieldProps<T, N>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { field, fieldState } = useController(controller);
  const [open, setOpen] = useState(false);
  const value = String(field.value ?? '');
  const error = fieldState.error?.message;
  return (
    <Labelled label={label} required={required} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || t('not chosen')}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.box, error ? styles.boxError : undefined, pressed && styles.boxPressed]}
      >
        <Text style={[styles.chosen, !value && styles.empty]}>{value || t('Choose')}</Text>
        <Icon name="calendar" size={21} color={colors.muted} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <Calendar
          value={value}
          min={min}
          max={max}
          onChoose={(day) => {
            setOpen(false);
            field.onChange(day);
          }}
        />
      </Sheet>
    </Labelled>
  );
}

type CheckFieldProps<T extends FieldValues, N extends FieldPath<T>> = UseControllerProps<T, N> & { label: string; hint?: string };

/** Yes or no: a box that gets a tick. The whole line can be tapped. */
export function CheckField<T extends FieldValues, N extends FieldPath<T>>({ label, hint, ...controller }: CheckFieldProps<T, N>) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { field } = useController(controller);
  const checked = field.value === true;
  return (
    <Pressable onPress={() => field.onChange(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} accessibilityHint={hint} style={styles.check}>
      <View style={[styles.checkBox, checked && styles.checkBoxOn]}>{checked && <Icon name="tick" size={18} color={colors.onPrimary} />}</View>
      <View style={styles.checkWords}>
        <Text style={styles.checkLabel}>{label}</Text>
        {hint && <Text style={type.meta}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  sheet: { gap: 18, padding: 16, paddingTop: 18, paddingBottom: 20, borderRadius: 12, backgroundColor: t.colors.surface },
  field: { gap: 6 },
  star: { fontSize: 14, color: t.colors.danger },
  // The lower line is dark enough to be seen (≥ 3:1), and the height is easy to hit with a finger
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.colors.inputLine,
    borderBottomColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  boxFocused: { borderColor: t.colors.accent, borderBottomColor: t.colors.accent },
  boxError: { borderColor: t.colors.danger, borderBottomColor: t.colors.danger },
  boxPressed: { backgroundColor: t.colors.pressed },
  // The same line height as in a chosen value: a date and a time stand side by side
  input: { flex: 1, fontSize: 16, lineHeight: 22, includeFontPadding: false, color: t.colors.textStrong, paddingVertical: 12, paddingHorizontal: 0 },
  multiline: { minHeight: 84, lineHeight: 23, textAlignVertical: 'top' },
  chosen: { flex: 1, fontSize: 16, lineHeight: 22, includeFontPadding: false, color: t.colors.textStrong, paddingVertical: 12 },
  empty: { color: t.colors.placeholder },
  check: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  checkBox: { width: 26, height: 26, borderRadius: 6, borderWidth: 1.5, borderColor: t.colors.inputBorder, backgroundColor: t.colors.inputBg, alignItems: 'center', justifyContent: 'center' },
  checkBoxOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primary },
  checkWords: { flex: 1, gap: 2 },
  checkLabel: { fontSize: 16, lineHeight: 23, color: t.colors.textStrong },
}));
