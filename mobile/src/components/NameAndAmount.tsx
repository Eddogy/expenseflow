import { useState } from 'react';
import { Text, View } from 'react-native';

import { formatMoney } from '@/lib/format';
import { isWordCut, shorten } from '@/lib/shorten';
import { fontFiles, makeStyles } from '@/theme';

/** Where and how much. With large letters the amount goes under the name: no word is cut in half to make room for it. */
export function NameAndAmount({ name, amount }: { name: string; amount: number | null }) {
  const styles = useStyles();
  // Only the phone knows how wide the letters are, so the name is drawn first and looked at after that
  const [alone, setAlone] = useState(false);
  const words = shorten(name, 60);
  return (
    <View style={styles.line}>
      <Text
        style={[styles.name, alone && styles.alone]}
        onTextLayout={({ nativeEvent }) => {
          if (isWordCut(words, nativeEvent.lines.map((line) => line.text))) setAlone(true);
        }}
      >
        {words}
      </Text>
      {amount !== null && <Text style={styles.amount}>{formatMoney(amount)}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  name: { flexShrink: 1, flexGrow: 1, flexBasis: 130, fontSize: 16, fontWeight: '600', lineHeight: 22, color: t.colors.textStrong },
  alone: { flexBasis: '100%' },
  amount: { fontFamily: fontFiles.mono, fontSize: 16, lineHeight: 22, color: t.colors.textStrong },
}));
