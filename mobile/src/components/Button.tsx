import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { fixed, makeStyles, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

// main – the action of the screen (one), second – everything else, danger – deleting (red ink), quiet – only a word.
type Variant = 'main' | 'second' | 'danger' | 'quiet';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
  icon?: IconName;
  /** On a black part: outlined with light. */
  onNight?: boolean;
  small?: boolean;
}

export function Button({ title, onPress, variant = 'main', disabled = false, busy = false, icon, onNight = false, small = false }: ButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const ink =
    variant === 'main'
      ? fixed.onMint
      : variant === 'danger'
        ? onNight ? fixed.nightDanger : colors.danger
        : onNight ? fixed.white : variant === 'quiet' ? colors.link : colors.textStrong;
  return (
    <Pressable
      accessibilityRole="button"
      // While it is busy the turning sign takes the place of the icon, and the words stay
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      android_ripple={{ color: variant === 'main' ? 'rgba(3,20,12,0.16)' : 'rgba(61,220,151,0.16)', foreground: true }}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        variant === 'main' && styles.main,
        (variant === 'second' || variant === 'danger') && (onNight ? styles.nightOutline : styles.outline),
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.content}>
        {busy ? <ActivityIndicator size="small" color={ink} /> : icon && <Icon name={icon} size={small ? 18 : 22} color={ink} />}
        <Text style={[styles.text, small && styles.textSmall, { color: ink }]} maxFontSizeMultiplier={1.6}>
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

/** A round place for one icon, easy to hit with a thumb. It has no words, so the label is required. */
export function IconButton({ icon, label, color, onPress, size = 23 }: { icon: IconName; label: string; color: string; onPress: () => void; size?: number }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.icon, pressed && styles.iconPressed]}>
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  base: { minHeight: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 8, overflow: 'hidden' },
  small: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 6 },
  main: { backgroundColor: t.colors.primary },
  outline: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.borderStrong },
  nightOutline: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(201,218,209,0.32)' },
  pressed: { transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.55 },
  content: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  text: { flexShrink: 1, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  textSmall: { fontSize: 15, fontWeight: '700' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { backgroundColor: 'rgba(61,220,151,0.14)' },
}));
