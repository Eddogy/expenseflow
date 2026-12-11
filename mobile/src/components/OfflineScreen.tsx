import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';

interface OfflineScreenProps {
  onRetry: () => void;
  onSignOut: () => void;
}

/**
 * Paleidus be interneto: žetonas telefone yra, todėl rodome ne prisijungimą, o kvietimą bandyti dar kartą.
 * „Atsijungti“ – jei telefonu naudosis kitas darbuotojas.
 */
export function OfflineScreen({ onRetry, onSignOut }: OfflineScreenProps) {
  const { colors, common } = useTheme();
  const styles = useStyles();
  // Turinys neturi lįsti po būsenos ir navigacijos juostomis (Android piešia per visą ekraną).
  const insets = useSafeAreaInsets();
  return (
    <View style={[common.screen, styles.center, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.iconCircle}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
      </View>
      <Text style={styles.title}>Nėra ryšio</Text>
      <Text style={styles.text}>Serveris nepasiekiamas – bandykite vėliau. Prisijungimas išsaugotas: atsiradus ryšiui slaptažodžio vesti nereikės.</Text>
      <View style={styles.actions}>
        <Button title="Bandyti dar kartą" onPress={onRetry} />
        <Button title="Atsijungti" variant="ghost" onPress={onSignOut} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, gap: 12 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: t.colors.noticeBg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: t.colors.textStrong },
  text: { fontSize: 15, lineHeight: 22, color: t.colors.muted, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 12 },
}));
