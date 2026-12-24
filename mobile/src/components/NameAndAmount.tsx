import { Text, useWindowDimensions, View } from 'react-native';

import { formatMoney } from '@/lib/format';
import { shorten } from '@/lib/shorten';
import { fontFiles, makeStyles } from '@/theme';

const LETTER = 16;

/** Where and how much. With large letters the amount goes under the name: no word is cut in half to make room for it. */
export function NameAndAmount({ name, amount }: { name: string; amount: number | null }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const longestWord = Math.max(...name.split(/[\s-]+/).map((word) => word.length));
  const room = longestWord * LETTER * 0.56 * fontScale; // a semibold letter is a little wider than half of its size
  return (
    <View style={styles.line}>
      <Text style={[styles.name, { flexBasis: Math.max(130, room) }]}>{shorten(name, 60)}</Text>
      {amount !== null && <Text style={styles.amount}>{formatMoney(amount)}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  // No flexShrink: when one child both grows and shrinks, React Native takes its flexBasis as 0 and the line never wraps
  name: { flexGrow: 1, maxWidth: '100%', fontSize: LETTER, fontWeight: '600', lineHeight: 22, color: t.colors.textStrong },
  amount: { fontFamily: fontFiles.mono, fontSize: LETTER, lineHeight: 22, color: t.colors.textStrong },
}));
