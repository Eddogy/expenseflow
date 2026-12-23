import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';

interface StateMessageProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  /** If given, a "Try again" button is shown. */
  onRetry?: () => void;
}

/** What an empty or failed state looks like: icon, title and explanation. */
export function StateMessage({ icon, title, text, onRetry }: StateMessageProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={30} color={colors.muted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {onRetry && <Button title={t('Try again')} variant="ghost" onPress={onRetry} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: t.colors.quietBg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '600', color: t.colors.textStrong, textAlign: 'center' },
  text: { fontSize: 15, color: t.colors.muted, textAlign: 'center', lineHeight: 22 },
}));
