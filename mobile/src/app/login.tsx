// The sign-in screen.
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/errors';
import { apiBaseUrl } from '@/api/session';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { FormCard, TextField } from '@/components/FormFields';
import { LanguageButton } from '@/components/LanguageButton';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { makeStyles, useTheme } from '@/theme';

interface LoginValues {
  email: string;
  password: string;
}

export default function LoginScreen() {
  const { t } = useTranslation();
  const { colors, common, scheme, toggle } = useTheme();
  const styles = useStyles();
  const { signIn } = useAuth();
  // This screen has no header, so it keeps its own distance from the system bars.
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginValues>({ defaultValues: { email: '', password: '' } });

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await signIn(values.email, values.password);
      // On success AuthProvider changes the state, and Stack.Protected shows the home screen.
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields.
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 56, paddingBottom: 20 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.form}>
          <Logo size={40} textSize={22} onLight />
          <Text style={styles.title} accessibilityRole="header">
            {t('Sign in to ExpenseFlow')}
          </Text>
          {error && (
            <Notice text={error} />
          )}
          <FormCard>
            <TextField
              control={control}
              name="email"
              label={t('Email')}
              rules={{ required: t('Enter your email.') }}
              input={{ keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email', placeholder: 'vardas.pavarde@logitera.lt' }}
            />
            <TextField
              control={control}
              name="password"
              label={t('Password')}
              rules={{ required: t('Enter a password.') }}
              input={{ secureTextEntry: true, autoCapitalize: 'none', autoComplete: 'password' }}
            />
          </FormCard>
          <Button title={t('Sign in')} onPress={submit} busy={formState.isSubmitting} />

          {/* Accounts are created on the website, and an administrator approves them. */}
          <Text style={styles.register}>
            {t('No account yet?')}
            <Text style={styles.link} onPress={() => void Linking.openURL(`${apiBaseUrl}/register`)} accessibilityRole="link">
              {t('Create an account')}
            </Text>
          </Text>
        </View>

        {/* The version from app.json shows which APK is installed. */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>ExpenseFlow v{Constants.expoConfig?.version ?? ''}</Text>
          <Text style={[styles.footerText, styles.footerLink]} onPress={() => void Linking.openURL(`${apiBaseUrl}/privacy`)} accessibilityRole="link">
            {t('Privacy notice')}
          </Text>
          <LanguageButton color={colors.muted} />
          <Pressable
            onPress={toggle}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={scheme === 'dark' ? t('Switch to the light theme') : t('Switch to the dark theme')}
          >
            <Ionicons name={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.muted} />
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'space-between' },
  form: { gap: 20 },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.5, color: t.colors.textStrong, marginTop: 16 },
  register: { fontSize: 15, color: t.colors.muted, textAlign: 'center', marginTop: 4 },
  link: { fontSize: 15, fontWeight: '600', color: t.colors.primaryText, textDecorationLine: 'underline' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 40 },
  footerText: { fontSize: 13, color: t.colors.muted },
  footerLink: { textDecorationLine: 'underline' },
}));
