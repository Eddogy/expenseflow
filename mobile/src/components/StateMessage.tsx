import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';

interface StateMessageProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  /** Jei nurodyta – rodomas mygtukas „Bandyti dar kartą“. */
  onRetry?: () => void;
}

/** Tuščios ar nepavykusios būsenos vaizdas: ikona, antraštė ir paaiškinimas. */
export function StateMessage({ icon, title, text, onRetry }: StateMessageProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={30} color={colors.muted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {onRetry && <Button title="Bandyti dar kartą" variant="ghost" onPress={onRetry} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: t.colors.quietBg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '600', color: t.colors.textStrong, textAlign: 'center' },
  text: { fontSize: 15, color: t.colors.muted, textAlign: 'center', lineHeight: 22 },
}));
