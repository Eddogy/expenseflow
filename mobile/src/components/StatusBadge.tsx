import { Text, View } from 'react-native';

import type { ExpenseStatus } from '@/api/types';
import { statusLabel } from '@/lib/labels';
import { darkColors, makeStyles, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

// A status is always a word too, so that people who do not see colours can tell it.

const marks: Record<ExpenseStatus, IconName> = { Submitted: 'clock', Approved: 'tick', Rejected: 'close', Paid: 'euro' };

/** Only the mark; the word must be next to it. */
export function StatusMark({ status, size = 17, onNight = false }: { status: ExpenseStatus; size?: number; onNight?: boolean }) {
  const { colors } = useTheme();
  return <Icon name={marks[status]} size={size} color={(onNight ? darkColors : colors).status[status]} />;
}

export function StatusBadge({ status, onNight = false }: { status: ExpenseStatus; onNight?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.status} accessible accessibilityLabel={statusLabel(status)}>
      <StatusMark status={status} onNight={onNight} />
      <Text style={[styles.label, onNight && styles.onNight]}>{statusLabel(status)}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 14, fontWeight: '500', color: t.colors.text },
  onNight: { fontSize: 16, fontWeight: '600', color: darkColors.text },
}));
