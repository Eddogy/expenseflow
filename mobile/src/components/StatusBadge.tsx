import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { ExpenseStatus } from '@/api/types';
import { makeStyles, useTheme } from '@/theme';

// Būsena rodoma ženklu ir žodžiu, kad ją būtų galima atskirti ne tik pagal spalvą.

// API grąžina būseną be lietuviškų raidžių („Apmoketa“), o naudotojui rodome taisyklingai.
export const statusLabels: Record<ExpenseStatus, string> = {
  Pateikta: 'Pateikta',
  Patvirtinta: 'Patvirtinta',
  Atmesta: 'Atmesta',
  Apmoketa: 'Apmokėta',
};

// Ženklų keliai 20×20 tinklelyje (tie patys kaip svetainėje).
const marks: Record<Exclude<ExpenseStatus, 'Apmoketa'>, string> = {
  Pateikta: 'M10 6.5V10l2.3 1.5',
  Patvirtinta: 'm6.8 10.2 2.2 2.2 4.2-4.4',
  Atmesta: 'm7.5 7.5 5 5M12.5 7.5l-5 5',
};

/** Tik ženklas (be žodžio) – pvz., eigoje, kur žodis parašytas šalia. */
export function StatusIcon({ status, size = 18 }: { status: ExpenseStatus; size?: number }) {
  const { colors } = useTheme();
  const color = colors.status[status];
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      {status === 'Apmoketa' ? (
        <>
          <Circle cx="10" cy="10" r="8" fill={color} />
          <Path d="m6.6 10.2 2.3 2.3 4.5-4.7" stroke={colors.statusOn} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <Circle cx="10" cy="10" r="7.2" stroke={color} strokeWidth={1.8} />
          <Path d={marks[status]} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  const styles = useStyles();
  return (
    <View style={styles.status} accessible accessibilityLabel={statusLabels[status]}>
      <StatusIcon status={status} />
      <Text style={styles.label}>{statusLabels[status]}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: t.colors.textStrong },
}));
