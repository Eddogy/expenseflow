import { Text, View } from 'react-native';

import { fixed, makeStyles, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

interface NoticeProps {
  text: string;
  /** An error is in red; a warning only says something. */
  tone?: 'danger' | 'warning';
  icon?: IconName;
  onNight?: boolean;
}

/** An error or a warning: a mark and words, without a coloured field. A screen reader reads it as soon as it appears. */
export function Notice({ text, tone = 'danger', icon = 'alert', onNight = false }: NoticeProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const ink = tone === 'warning' ? (onNight ? fixed.nightText : colors.warning) : onNight ? fixed.nightDanger : colors.danger;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name={icon} size={20} color={ink} style={styles.icon} />
      <Text style={[styles.text, onNight && styles.onNight]}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  icon: { marginTop: 1 }, // level with the first line of the text
  text: { flex: 1, fontSize: 15, lineHeight: 22, color: t.colors.textStrong },
  onNight: { color: fixed.white },
}));
