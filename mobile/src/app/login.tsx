// Sign-in: what the app is for on black, and the form on white paper under it.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Linking, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { apiBaseUrl } from '@/api/session';
import { lastEmail } from '@/auth/lastEmail';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { ShortChoice } from '@/components/Choice';
import { TextField } from '@/components/FormFields';
import { Logo } from '@/components/Logo';
import { ClockCover, Night } from '@/components/Night';
import { Notice } from '@/components/Notice';
import { Slip, SlipDash, SlipLine, Stamp } from '@/components/Paper';
import { chooseLanguage, currentLanguage, languages } from '@/i18n';
import { formatAmount } from '@/lib/format';
import { useKeyboardOpen } from '@/lib/useKeyboardOpen';
import { fixed, fontFiles, makeStyles, useTheme } from '@/theme';

interface LoginValues {
  email: string;
  password: string;
}

export default function LoginScreen() {
  const { t } = useTranslation();
  const { common, type } = useTheme();
  const styles = useStyles();
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginValues>({ defaultValues: { email: lastEmail(), password: '' } });
  // The example of an address belongs to the company; without the connection the field is simply empty
  const setup = useQuery({ queryKey: ['setup'], queryFn: () => unwrap(api.GET('/api/v1/setup')), staleTime: Infinity, retry: false });
  const domain = setup.data?.emailDomain;

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await signIn(values.email, values.password); // then Stack.Protected shows the home screen
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  // A receipt is only a picture: where there is no room for it, there is no receipt. While typing, the button has to stay in sight
  const typing = useKeyboardOpen();
  const roomy = height / fontScale > 720 && !typing;
  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" bounces={false}>
        <Night flow="full" flowDown={roomy ? 58 : 0} style={[styles.top, roomy && styles.topRoomy, typing && styles.topTyping]}>
          <View style={styles.bar}>
            <Logo size={38} />
            <ShortChoice
              label={t('Language')}
              options={languages.map((l) => ({ value: l.value, label: l.short }))}
              value={currentLanguage()}
              onChange={chooseLanguage}
            />
          </View>
          <Text style={styles.motto} maxFontSizeMultiplier={1.3}>
            {t('Receipt in your phone, money in your pocket')}
          </Text>
          {roomy && <SampleReceipt />}
        </Night>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
          <Text style={type.title} accessibilityRole="header">
            {t('Sign in to ExpenseFlow')}
          </Text>
          {error && <Notice text={error} />}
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
          <Button title={formState.isSubmitting ? t('Signing in…') : t('Sign in')} onPress={() => void submit()} busy={formState.isSubmitting} />
          <View style={styles.foot}>
            {domain === '' ? (
              <Text style={styles.footText}>{t('No account yet? Ask your administrator for an invitation.')}</Text>
            ) : (
              <Text style={styles.footText}>
                {t('No account yet?')}{' '}
                <Text style={type.link} onPress={() => void Linking.openURL(`${apiBaseUrl}/register`)} accessibilityRole="link">
                  {t('Create an account')}
                </Text>
              </Text>
            )}
            <Text style={styles.privacy} onPress={() => void Linking.openURL(`${apiBaseUrl}/privacy`)} accessibilityRole="link">
              {t('Privacy notice')}
            </Text>
          </View>
        </View>
      </ScrollView>
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

/** A receipt that has already been paid back looks out from under the form. */
function SampleReceipt() {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.receipt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Slip>
        <Text style={styles.shop} allowFontScaling={false}>
          {t('Coffee Stop').toUpperCase()}
        </Text>
        <SlipDash />
        <SlipLine left={t('Latte 2 × 3.20')} right={formatAmount(6.4)} grow={1} />
        <SlipLine left={t('Sandwich')} right={formatAmount(4.9)} grow={1} />
        <SlipDash />
        <SlipLine left="EUR" right={formatAmount(11.3)} total grow={1} />
        <Stamp text={t('Paid')} color={fixed.slipGreen} style={styles.stamp} />
      </Slip>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1 },
  top: { paddingBottom: 52 },
  topRoomy: { paddingBottom: 158 },
  topTyping: { paddingBottom: 38 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginRight: -8 },
  motto: { fontSize: 33, fontWeight: '700', letterSpacing: -0.9, lineHeight: 39, color: fixed.white, marginTop: 26, maxWidth: 330 },
  receipt: { position: 'absolute', right: 26, bottom: -76, width: 196, transform: [{ rotate: '-5deg' }] },
  shop: { fontFamily: fontFiles.monoBold, fontSize: 15, textAlign: 'center', color: fixed.slipInk },
  stamp: { position: 'absolute', left: 16, top: 62 },
  sheet: { flexGrow: 1, marginTop: -22, paddingHorizontal: 20, paddingTop: 26, gap: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: t.colors.surface },
  foot: { flexGrow: 1, justifyContent: 'space-between', gap: 18, paddingTop: 4 },
  footText: { fontSize: 15, lineHeight: 22, color: t.colors.muted },
  privacy: { fontSize: 14, color: t.colors.muted, textDecorationLine: 'underline' },
}));
