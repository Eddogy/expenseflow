// The first start: which company's ExpenseFlow the phone should talk to.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { findServer, type FoundServer } from '@/api/findServer';
import { serverAddress } from '@/api/serverAddress';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { EntryScreen } from '@/components/EntryScreen';
import { TextField } from '@/components/FormFields';
import { Icon } from '@/components/Icon';
import type { TextKey } from '@/i18n';
import { fixed, makeStyles, useTheme } from '@/theme';

const problems: Record<Exclude<FoundServer['kind'], 'found'>, TextKey> = {
  notAnAddress: 'This does not look like an address. Example: expenses.company.com',
  silent: 'This address does not answer. Check it for mistakes, and whether the phone is online.',
  other: 'There is another website at this address, not ExpenseFlow.',
  notReady: 'ExpenseFlow is here, but it is not set up yet. Open this address on a computer and finish the first start.',
};

/** The same system with a made-up company, running inside a browser: for somebody who has the app but no server. */
const DEMONSTRATION = 'https://eddogy.github.io/expenseflow/';

export default function ServerScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { chooseServer } = useAuth();
  const [before] = useState(serverAddress);
  const { control, handleSubmit, setError, formState } = useForm({ defaultValues: { address: before.replace(/^https:\/\//, '') } });

  const submit = handleSubmit(async ({ address }) => {
    const found = await findServer(address);
    if (found.kind !== 'found') return setError('address', { message: t(problems[found.kind]) });
    chooseServer(found.address);
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  });

  return (
    <EntryScreen headline={t('Find your company first')} picture={(room) => room >= 138 && <AddressBar />}>
      <Text style={type.title} accessibilityRole="header">
        {t('Where does your company open ExpenseFlow?')}
      </Text>
      <TextField
        control={control}
        name="address"
        label={t('Company address')}
        rules={{ required: t('Enter the address.') }}
        hint={t('The one you see at the top of the browser. It is in your invitation too.')}
        input={{
          keyboardType: 'url',
          autoCapitalize: 'none',
          autoCorrect: false,
          autoComplete: 'url',
          placeholder: t('expenses.company.com'),
          returnKeyType: 'go',
          onSubmitEditing: () => void submit(),
        }}
      />
      <Button title={formState.isSubmitting ? t('Looking for it…') : t('Continue')} onPress={() => void submit()} busy={formState.isSubmitting} />
      {before !== '' ? (
        <Button title={t('Cancel')} variant="quiet" onPress={() => router.back()} />
      ) : (
        <Text style={styles.noAddress}>
          {t('No address yet?')}{' '}
          <Text style={type.link} onPress={() => void Linking.openURL(DEMONSTRATION)} accessibilityRole="link">
            {t('Try it with a made-up company')}
          </Text>
        </Text>
      )}
    </EntryScreen>
  );
}

/** Where to look for the address: the top of a browser with ExpenseFlow open in it. */
function AddressBar() {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.browser}>
      <View style={styles.address}>
        <Icon name="lock" size={15} color={fixed.mint} />
        <Text style={styles.addressText} allowFontScaling={false}>
          {t('expenses.company.com')}
        </Text>
      </View>
      <View style={styles.line} />
      <View style={[styles.line, styles.lineShort]} />
    </View>
  );
}

const useStyles = makeStyles(({ type }) => ({
  noAddress: { ...type.body, textAlign: 'center' },
  browser: { marginVertical: 'auto', padding: 14, paddingBottom: 20, gap: 12, borderRadius: 14, borderWidth: 1, borderColor: fixed.nightLine, backgroundColor: fixed.nightTop },
  address: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 40, paddingHorizontal: 13, borderRadius: 20, backgroundColor: fixed.bar },
  addressText: { fontSize: 15, fontWeight: '600', color: fixed.white },
  line: { height: 9, borderRadius: 5, marginLeft: 6, width: '58%', backgroundColor: fixed.nightLine },
  lineShort: { width: '36%' },
}));
