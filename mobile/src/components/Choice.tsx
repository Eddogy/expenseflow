import { Pressable, Text, View } from 'react-native';

import { fixed, makeStyles } from '@/theme';

interface ChoiceProps<T extends string> {
  /** What is being chosen, for the screen reader. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A few words next to each other, one of them chosen: a language, a theme. */
export function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            style={({ pressed }) => [styles.option, chosen && styles.chosen, pressed && styles.pressed]}
          >
            <Text style={[styles.text, chosen && styles.textChosen]} maxFontSizeMultiplier={1.5}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "LT  EN" on the black sign-in screen: the current one is written in white. */
export function ShortChoice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const styles = useStyles();
  return (
    <View style={styles.short} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} hitSlop={4} accessibilityRole="radio" accessibilityState={{ checked: chosen }} style={styles.shortOption}>
            <Text style={[styles.shortText, chosen && styles.shortChosen]} maxFontSizeMultiplier={1.4}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexGrow: 1, minHeight: 46, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' },
  chosen: { borderColor: t.colors.accent, backgroundColor: t.colors.picked },
  pressed: { backgroundColor: t.colors.pressed },
  text: { fontSize: 16, fontWeight: '500', color: t.colors.text },
  textChosen: { fontWeight: '700', color: t.colors.textStrong },

  short: { flexDirection: 'row' },
  shortOption: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  shortText: { fontSize: 15, fontWeight: '600', color: fixed.nightMuted },
  shortChosen: { color: fixed.white },
}));
