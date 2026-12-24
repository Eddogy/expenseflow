// The way into the made-up company: the server starts inside the phone, and then its employee is signed in by themselves.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { EntryScreen } from '@/components/EntryScreen';
import { Notice } from '@/components/Notice';
import { DEMONSTRATION, restart, SAMPLE_EMPLOYEE, useDemoServer } from '@/demo/server';
import { makeStyles, useTheme } from '@/theme';

export default function DemonstrationScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const { signIn, chooseServer } = useAuth();
  const news = useDemoServer();
  const [error, setError] = useState<string | null>(null);
  const password = news.kind === 'ready' ? news.password : null;

  const enter = useCallback(
    (secret: string) => signIn(SAMPLE_EMPLOYEE, secret).catch((e: unknown) => setError(errorMessage(e))),
    [signIn],
  );
  useEffect(() => {
    if (password !== null) void enter(password);
  }, [password, enter]);

  const again = () => {
    setError(null);
    restart();
  };

  const failed = news.kind === 'failed' || error !== null;
  const part = news.kind === 'downloading' ? news.done * 0.7 : news.kind === 'filling' ? 0.85 : 1;
  return (
    <EntryScreen headline={t('Receipt in your phone, money in your pocket')} picture={() => null}>
      <Text style={type.title} accessibilityRole="header">
        {t('A made-up company')}
      </Text>
      {failed ? (
        <>
          <Notice text={error ?? t('The server did not start on this phone. It needs the internet and a phone that is not very old.')} />
          <Button title={t('Try again')} icon="again" onPress={again} />
          <Button title={t('Open it in the browser')} variant="second" onPress={() => void Linking.openURL(`${DEMONSTRATION}/`)} />
        </>
      ) : (
        <>
          <Text style={type.body}>{t('You will be Paulius, an employee. The server starts inside your phone, so nothing you do here leaves it. When you close the app, everything begins again.')}</Text>
          <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}>
            <View style={[styles.done, { width: `${Math.round(part * 100)}%` }]} />
          </View>
          <Text style={type.meta} accessibilityLiveRegion="polite">
            {news.kind === 'downloading' ? t('Bringing the server to your phone, about 12 MB…') : t('Filling in the sample data…')}
          </Text>
        </>
      )}
      <Button title={t('I have the address of my company')} variant="quiet" onPress={() => chooseServer(null)} />
    </EntryScreen>
  );
}

const useStyles = makeStyles((t) => ({
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.colors.border },
  done: { height: 8, borderRadius: 4, backgroundColor: t.colors.accent },
}));
