import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface StateMessageProps {
  icon: IconName;
  title: string;
  text: string;
  /** If given, a "Try again" button is shown. */
  onRetry?: () => void;
}

/** What an empty or failed screen says: what happened and what to do now. */
export function StateMessage({ icon, title, text, onRetry }: StateMessageProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Icon name={icon} size={40} color={colors.muted} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {onRetry && (
        <View style={styles.retry}>
          <Button title={t('Try again')} variant="second" icon="again" onPress={onRetry} />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: 8, paddingVertical: 40, paddingHorizontal: 28 },
  title: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3, color: t.colors.textStrong, marginTop: 8 },
  text: { fontSize: 16, color: t.colors.muted, lineHeight: 23 },
  retry: { flexDirection: 'row', marginTop: 10 },
}));
