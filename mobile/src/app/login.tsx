// Prisijungimo ekranas.
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/errors';
import { apiBaseUrl } from '@/api/session';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/Button';
import { FormCard, TextField } from '@/components/FormFields';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { makeStyles, useTheme } from '@/theme';

interface LoginValues {
  email: string;
  password: string;
}

export default function LoginScreen() {
  const { colors, common, scheme, toggle } = useTheme();
  const styles = useStyles();
  const { signIn } = useAuth();
  // Ekranas be antraštės, todėl atitraukiame nuo sistemos juostų.
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginValues>({ defaultValues: { email: '', password: '' } });

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await signIn(values.email, values.password);
      // Sėkmės atveju AuthProvider pakeičia būseną, o Stack.Protected parodo pradžios ekraną.
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    // „padding“ ir Android'e: nuo Android 15 langas su klaviatūra nebemažėja, todėl ji uždengtų laukus.
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 56, paddingBottom: 20 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.form}>
          <Logo size={40} textSize={22} onLight />
          <Text style={styles.title} accessibilityRole="header">
            Prisijungimas
          </Text>
          {error && (
            <Notice text={error} />
          )}
          <FormCard>
            <TextField
              control={control}
              name="email"
              label="El. paštas"
              rules={{ required: 'El. paštas privalomas.' }}
              input={{ keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email', placeholder: 'vardas.pavarde@expenseflow.lt' }}
            />
            <TextField
              control={control}
              name="password"
              label="Slaptažodis"
              rules={{ required: 'Slaptažodis privalomas.' }}
              input={{ secureTextEntry: true, autoCapitalize: 'none', autoComplete: 'password' }}
            />
          </FormCard>
          <Button title="Prisijungti" onPress={submit} busy={formState.isSubmitting} />

          {/* Registracija vyksta svetainėje: naujas paskyras tvirtina administratorius. */}
          <Text style={styles.register}>
            Neturite paskyros?{' '}
            <Text style={styles.link} onPress={() => void Linking.openURL(`${apiBaseUrl}/register`)} accessibilityRole="link">
              Registruotis
            </Text>
          </Text>
        </View>

        {/* Versija iš app.json – matyti, kuris APK įdiegtas. */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>ExpenseFlow v{Constants.expoConfig?.version ?? ''}</Text>
          <Text style={[styles.footerText, styles.footerLink]} onPress={() => void Linking.openURL(`${apiBaseUrl}/privacy`)} accessibilityRole="link">
            Privatumo pranešimas
          </Text>
          <Pressable
            onPress={toggle}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={scheme === 'dark' ? 'Įjungti šviesią temą' : 'Įjungti tamsią temą'}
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
