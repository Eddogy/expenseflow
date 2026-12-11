// Klaidos pranešimas; ekrano skaitytuvas jį perskaito, kai tik jis atsiranda.
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

export function Notice({ text }: { text: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Ionicons name="alert-circle" size={20} color={colors.danger} style={styles.icon} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // Ikona sulyginta su pirmąja teksto eilute.
  icon: { marginTop: 1 },
  text: { flex: 1, fontSize: 15, lineHeight: 22, color: t.colors.textStrong },
}));
