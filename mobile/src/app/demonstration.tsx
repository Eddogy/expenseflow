// The way into the made-up company: the server starts inside the phone, and then a visitor chooses whom to be.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { EntryScreen } from '@/components/EntryScreen';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { Dash } from '@/components/Paper';
import { samplePeople, type SamplePerson } from '@/demo/people';
import { DEMONSTRATION, restart, useDemoServer } from '@/demo/server';
import { makeStyles, useTheme } from '@/theme';

export default function DemonstrationScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const { chooseServer } = useAuth();
  const news = useDemoServer();
  const part = news.kind === 'downloading' ? news.done * 0.7 : 0.85;
  return (
    <EntryScreen headline={t('Receipt in your phone, money in your pocket')} picture={() => null}>
      <Text style={type.title} accessibilityRole="header">
        {news.kind === 'ready' ? t('Who will you be?') : t('A made-up company')}
      </Text>
      {news.kind === 'ready' ? (
        <People password={news.password} />
      ) : news.kind === 'failed' ? (
        <>
          <Notice text={t('The server did not start on this phone. It needs the internet and a phone that is not very old.')} />
          <Button title={t('Try again')} icon="again" onPress={restart} />
          <Button title={t('Open it in the browser')} variant="second" onPress={() => void Linking.openURL(`${DEMONSTRATION}/`)} />
        </>
      ) : (
        <>
          <Text style={type.body}>{t('The server starts inside your phone, so nothing you do here leaves it. When you close the app, everything begins again.')}</Text>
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

/** What one person does, another one sees: a receipt of Paulius waits for Eglė, and then for Gabija. */
function People({ password }: { password: string }) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { signIn } = useAuth();
  const [entering, setEntering] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enter(person: SamplePerson) {
    setError(null);
    setEntering(person.email);
    try {
      await signIn(person.email, password);
    } catch (e) {
      setError(errorMessage(e));
      setEntering(null);
    }
  }

  return (
    <View>
      {samplePeople.map((person, i) => (
        <View key={person.email}>
          {i > 0 && <Dash color={colors.borderStrong} />}
          <Pressable disabled={entering !== null} onPress={() => void enter(person)} accessibilityRole="button" style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
            <View style={styles.words}>
              <Text style={type.strong}>
                {t(person.job)}, {person.name.split(' ')[0]}
              </Text>
              <Text style={type.meta}>{t(person.does)}</Text>
            </View>
            {entering === person.email ? <ActivityIndicator color={colors.accent} /> : <Icon name="chevronRight" size={16} color={colors.muted} />}
          </Pressable>
        </View>
      ))}
      {error && <Notice text={error} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: t.colors.border },
  done: { height: 8, borderRadius: 4, backgroundColor: t.colors.accent },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10 },
  pressed: { opacity: 0.6 },
  words: { flex: 1, gap: 1 },
}));
