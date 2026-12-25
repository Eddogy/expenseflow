import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { serverAddress } from '@/api/serverAddress';
import { useAuth } from '@/auth/useAuth';
import { isDemonstration } from '@/demo/server';
import { chooseLanguage, currentLanguage, languages, type Language } from '@/i18n';
import { makeStyles, useTheme, type Preference } from '@/theme';

import { Button } from './Button';
import { Choice } from './Choice';
import { useFeedback } from './Feedback';
import { Dash } from './Paper';
import { Sheet } from './Sheet';

interface AccountSheetProps {
  open: boolean;
  onClose: () => void;
  name: string;
  /** Asked before signing out, when leaving would lose something (e.g. expenses that are not sent yet). */
  signOutWarning?: string;
}

/** Everything about the person and the app that is needed once a month, so it does not stand on the home screen. */
export function AccountSheet({ open, onClose, name, signOutWarning }: AccountSheetProps) {
  const { t } = useTranslation();
  const { colors, type, preference, choose } = useTheme();
  const styles = useStyles();
  const { signOut, changePerson } = useAuth();
  const { confirm } = useFeedback();
  const queryClient = useQueryClient();

  function changeLanguage(language: Language) {
    chooseLanguage(language);
    void queryClient.invalidateQueries(); // some sentences come from the server
  }

  async function leave(how: () => Promise<void>) {
    onClose();
    if (signOutWarning && !(await confirm({ title: t('Sign out?'), text: signOutWarning, confirmLabel: t('Sign out'), danger: true }))) return;
    await how();
  }

  const themes: readonly { value: Preference; label: string }[] = [
    { value: 'system', label: t('As on the phone') },
    { value: 'light', label: t('Light') },
    { value: 'dark', label: t('Dark') },
  ];

  return (
    <Sheet open={open} onClose={onClose} title={name}>
      <View style={styles.group}>
        <Text style={type.label}>{t('Language')}</Text>
        <Choice label={t('Language')} options={languages} value={currentLanguage()} onChange={changeLanguage} />
      </View>
      <View style={styles.group}>
        <Text style={type.label}>{t('Appearance')}</Text>
        <Choice label={t('Appearance')} options={themes} value={preference} onChange={choose} />
      </View>
      <Dash color={colors.borderStrong} style={styles.line} />
      {isDemonstration(serverAddress()) && <Button title={t('Be another person')} variant="second" icon="user" onPress={() => void leave(changePerson)} />}
      <Button title={t('Sign out')} variant="second" icon="logout" onPress={() => void leave(signOut)} />
      <View style={styles.foot}>
        <Text style={type.link} onPress={() => void Linking.openURL(`${serverAddress()}/privacy`)} accessibilityRole="link">
          {t('Privacy notice')}
        </Text>
        <Text style={type.meta}>ExpenseFlow {Constants.expoConfig?.version ?? ''}</Text>
        <Text style={type.meta}>© 2026 Edgaras Mitkus</Text>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  group: { gap: 8 },
  line: { marginVertical: 4 },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, paddingTop: 2 },
}));
