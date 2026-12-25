import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Dash } from './Paper';

/** Data written as on a receipt: what it is on the left, the value on the right. */
export function Facts({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.facts}>{children}</View>;
}

export function Fact({ name, value, first = false }: { name: string; value: string; first?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View accessible>
      {!first && <Dash color={colors.border} />}
      <View style={styles.fact}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  facts: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 12, backgroundColor: t.colors.surface },
  // With large text the value goes to its own line
  fact: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16, rowGap: 1, paddingVertical: 11 },
  name: { fontSize: 15, lineHeight: 22, color: t.colors.muted },
  // No flexShrink, or React Native takes flexBasis as 0 and the line never wraps
  value: { flexGrow: 1, flexBasis: 170, maxWidth: '100%', textAlign: 'right', fontSize: 16, lineHeight: 22, color: t.colors.textStrong },
}));
