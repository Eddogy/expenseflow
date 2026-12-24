import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { fixed, makeStyles } from '@/theme';

import { Button } from './Button';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Night } from './Night';

interface OfflineScreenProps {
  onRetry: () => void;
  onSignOut: () => void;
}

/**
 * Started without internet and with nothing remembered: the phone still has a token, so we invite to try again
 * instead of asking to sign in. "Sign out" is there in case another person is going to use the phone.
 */
export function OfflineScreen({ onRetry, onSignOut }: OfflineScreenProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Night flow="quiet" style={styles.page}>
      <Logo size={34} />
      <View style={styles.words}>
        <Icon name="offline" size={44} color={fixed.nightMuted} />
        <Text style={styles.title} accessibilityRole="header">
          {t('No connection')}
        </Text>
        <Text style={styles.text}>{t('The server cannot be reached. You are still signed in: once the connection is back, there is no need to enter the password.')}</Text>
      </View>
      <View style={styles.actions}>
        <Button title={t('Try again')} icon="again" onPress={onRetry} />
        <Button title={t('Sign out')} variant="quiet" onNight onPress={onSignOut} />
      </View>
    </Night>
  );
}

const useStyles = makeStyles(() => ({
  page: { flex: 1, justifyContent: 'space-between', paddingTop: 64, paddingBottom: 48 },
  words: { gap: 10 },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6, color: fixed.white, marginTop: 8 },
  text: { fontSize: 16, lineHeight: 24, color: fixed.nightText },
  actions: { gap: 6 },
}));
