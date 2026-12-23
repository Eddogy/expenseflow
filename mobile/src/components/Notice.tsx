// An error message; a screen reader reads it as soon as it appears.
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
  // The icon is in line with the first line of the text.
  icon: { marginTop: 1 },
  text: { flex: 1, fontSize: 15, lineHeight: 22, color: t.colors.textStrong },
}));
