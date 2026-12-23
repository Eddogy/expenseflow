import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';

interface OfflineScreenProps {
  onRetry: () => void;
  onSignOut: () => void;
}

/**
 * Started without internet: the phone has a token, so we invite to try again instead of asking to sign in.
 * "Sign out" is there in case another employee is going to use the phone.
 */
export function OfflineScreen({ onRetry, onSignOut }: OfflineScreenProps) {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const styles = useStyles();
  // The content must not slide under the status and navigation bars (Android draws over the whole screen).
  const insets = useSafeAreaInsets();
  return (
    <View style={[common.screen, styles.center, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.iconCircle}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
      </View>
      <Text style={styles.title}>{t('No connection')}</Text>
      <Text style={styles.text}>{t('The server cannot be reached. You are still signed in: once the connection is back, there is no need to enter the password.')}</Text>
      <View style={styles.actions}>
        <Button title={t('Try again')} onPress={onRetry} />
        <Button title={t('Sign out')} variant="ghost" onPress={onSignOut} />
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
