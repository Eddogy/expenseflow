// Sign-in: what the app is for on black, and the form on white paper under it.
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, Linking, Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { canChooseServer, useServerAddress } from '@/api/serverAddress';
import { lastEmail } from '@/auth/lastEmail';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { EntryScreen } from '@/components/EntryScreen';
import { TextField } from '@/components/FormFields';
import { Notice } from '@/components/Notice';
import { Slip, SlipDash, SlipLine, Stamp } from '@/components/Paper';
import { formatAmount, formatMoney } from '@/lib/format';
import { fixed, fontFiles, makeStyles, useTheme } from '@/theme';

interface LoginValues {
  email: string;
  password: string;
}

export default function LoginScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const { signIn, signInWithCompany } = useAuth();
  const server = useServerAddress();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginValues>({ defaultValues: { email: lastEmail(), password: '' } });
  // The example of an address belongs to the company; without the connection the field is simply empty
  const setup = useQuery({ queryKey: ['setup', server], queryFn: () => unwrap(api.GET('/api/v1/setup')), staleTime: Infinity, retry: false });
  const domain = setup.data?.emailDomain;
  const company = setup.data?.companySignIn ?? null; // null – this company has no accounts elsewhere
  const [isAsking, setIsAsking] = useState(false); // the browser is open

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await signIn(values.email, values.password); // then Stack.Protected shows the home screen
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const askCompany = async () => {
    setError(null);
    Keyboard.dismiss(); // otherwise it comes up again when the browser closes and covers the answer
    setIsAsking(true);
    try {
      await signInWithCompany();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <EntryScreen headline={t('Receipt in your phone, money in your pocket')} picture={(room) => <SampleReceipt room={room} />}>
      <Text style={type.title} accessibilityRole="header">
        {t('Sign in to ExpenseFlow')}
      </Text>
      {error && <Notice text={error} />}
      {company !== null && (
        <>
          <Button
            title={company === '' ? t('Sign in with the company account') : t('Sign in with {{name}}', { name: company })}
            onPress={() => void askCompany()}
            busy={isAsking}
          />
          <Text style={styles.or}>{t('or with a password')}</Text>
        </>
      )}
      <TextField
        control={control}
        name="email"
        label={t('Email')}
        rules={{ required: t('Enter your email.') }}
        input={{ keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email', placeholder: domain ? `${t('name.surname')}@${domain}` : undefined }}
      />
      <TextField
        control={control}
        name="password"
        label={t('Password')}
        rules={{ required: t('Enter a password.') }}
        input={{ secureTextEntry: true, autoCapitalize: 'none', autoComplete: 'password', returnKeyType: 'go', onSubmitEditing: () => void submit() }}
      />
      <Button
        title={formState.isSubmitting ? t('Signing in…') : t('Sign in')}
        variant={company === null ? 'main' : 'second'}
        onPress={() => void submit()}
        busy={formState.isSubmitting}
      />
      <View style={styles.foot}>
        {domain === '' ? (
          <Text style={styles.footText}>{t('No account yet? Ask your administrator for an invitation.')}</Text>
        ) : (
          <Text style={styles.footText}>
            {t('No account yet?')}{' '}
            <Text style={type.link} onPress={() => void Linking.openURL(`${server}/register`)} accessibilityRole="link">
              {t('Create an account')}
            </Text>
          </Text>
        )}
        <View style={styles.last}>
          {canChooseServer && <ServerLine address={server} />}
          <Text style={styles.small} onPress={() => void Linking.openURL(`${server}/privacy`)} accessibilityRole="link">
            {t('Privacy notice')}
          </Text>
        </View>
      </View>
    </EntryScreen>
  );
}

/** Which company the app talks to, so that a password is not typed for the wrong one. */
function ServerLine({ address }: { address: string }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  return (
    <>
      {address.startsWith('http://') && <Notice tone="warning" text={t('This connection is not encrypted. Use it only to try ExpenseFlow out.')} />}
      <Text style={styles.server}>
        {address.replace(/^https?:\/\//, '')}{' '}
        <Text style={type.link} onPress={() => router.push('/server')} accessibilityRole="link">
          {t('Change the address')}
        </Text>
      </Text>
    </>
  );
}

/** A receipt that has already been paid back. It is always seen whole: with its goods, with the amount only, or not at all. */
function SampleReceipt({ room }: { room: number }) {
  const { t } = useTranslation();
  const styles = useStyles();
  if (room < 122) return null;
  return (
    <View style={styles.place}>
      <Slip style={styles.receipt}>
        <Text style={styles.shop} allowFontScaling={false}>
          {t('Coffee Stop').toUpperCase()}
        </Text>
        <SlipDash />
        {room >= 188 && (
          <>
            <SlipLine left={t('Latte 2 × 3.20')} right={formatAmount(6.4)} grow={1} />
            <SlipLine left={t('Sandwich')} right={formatAmount(4.9)} grow={1} />
            <SlipDash />
          </>
        )}
        <SlipLine left="" right={formatMoney(11.3)} total grow={1} />
        <Stamp text={t('Paid')} color={fixed.slipGreen} small style={styles.stamp} />
      </Slip>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { flexGrow: 1, justifyContent: 'center', alignItems: 'flex-end', paddingRight: 6 },
  receipt: { width: 196, transform: [{ rotate: '-5deg' }] },
  shop: { fontFamily: fontFiles.monoBold, fontSize: 15, textAlign: 'center', color: fixed.slipInk },
  stamp: { position: 'absolute', left: 12, bottom: 16 }, // beside the amount, so that every word can be read
  or: { fontSize: 15, lineHeight: 22, textAlign: 'center', color: t.colors.muted },
  foot: { flexGrow: 1, justifyContent: 'space-between', gap: 22, paddingTop: 4 },
  footText: { fontSize: 15, lineHeight: 22, color: t.colors.muted },
  last: { gap: 12 },
  server: { fontSize: 14, lineHeight: 21, color: t.colors.muted },
  small: { fontSize: 14, color: t.colors.muted, textDecorationLine: 'underline' },
}));
