import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

// primary – the main action, ghost – a secondary one, danger – deleting, band – on the dark header.
type Variant = 'primary' | 'ghost' | 'danger' | 'band';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
  /** An icon before the text (e.g. "add", "camera-outline"). */
  icon?: keyof typeof Ionicons.glyphMap;
  /** A smaller button (in the header). */
  compact?: boolean;
}

export function Button({ title, onPress, variant = 'primary', disabled, busy, icon, compact }: ButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const textColor = { primary: colors.onPrimary, ghost: colors.textStrong, danger: colors.textStrong, band: '#ffffff' }[variant];
  const iconColor = variant === 'danger' ? colors.danger : textColor;
  return (
    <Pressable
      accessibilityRole="button"
      // A busy button has no text, so without a label a screen reader could not name it.
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [styles.base, compact && styles.compact, styles[variant], (pressed || disabled) && styles.dim]}
    >
      {busy ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.content}>
          {icon && <Ionicons name={icon} size={compact ? 17 : 20} color={iconColor} />}
          <Text style={[styles.text, compact && styles.textCompact, { color: textColor }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  // A height of 50 is easy to hit with a thumb.
  base: { minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  compact: { minHeight: 40, paddingHorizontal: 14 },
  primary: { backgroundColor: t.colors.primary },
  ghost: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.borderStrong },
  danger: { backgroundColor: t.colors.quietBg },
  band: { backgroundColor: 'rgba(255,255,255,0.09)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  dim: { opacity: 0.6 },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { fontSize: 16, fontWeight: '600' },
  // The weight is repeated: without it this style would pick the thin font file and override the semi-bold one.
  textCompact: { fontSize: 15, fontWeight: '600' },
}));
