// Šakninis maketas: prisijungusiam rodomi programos ekranai, neprisijungusiam – prisijungimas.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';

import { AuthProvider } from '@/auth/AuthProvider';
import { useAuth } from '@/auth/useAuth';
import { FeedbackProvider } from '@/components/Feedback';
import { OfflineScreen } from '@/components/OfflineScreen';
import { fontFiles, makeStyles, ThemeProvider, useTheme } from '@/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

// Tik keturi naudojami šrifto storiai, kad programėlė būtų mažesnė.
const fonts = {
  [fontFiles.regular]: require('@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf'),
  [fontFiles.medium]: require('@expo-google-fonts/ibm-plex-sans/500Medium/IBMPlexSans_500Medium.ttf'),
  [fontFiles.semibold]: require('@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf'),
  [fontFiles.bold]: require('@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf'),
};

export default function RootLayout() {
  // Kol šriftai kraunasi, nieko nerodome, kad tekstas neperšoktų į kitą šriftą.
  // Nepavykus įkelti, rodome su telefono šriftu.
  const [fontsLoaded, fontError] = useFonts(fonts);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <FeedbackProvider>
            <RootStack />
          </FeedbackProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

/** Ekranai: prisijungusiam – pradžia, neprisijungusiam – tik prisijungimas (Stack.Protected). */
function RootStack() {
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const { status, retry, signOut } = useAuth();

  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }
  if (status === 'offline') {
    return <OfflineScreen onRetry={() => void retry()} onSignOut={() => void signOut()} />;
  }
  const signedIn = status === 'signedIn';
  return (
    <>
    {/* Ekranai su tamsia juosta būsenos juostos spalvą nustato patys. */}
    <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.textStrong,
        headerTitleStyle: { fontFamily: fontFiles.bold, fontSize: 18 },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={signedIn}>
        {/* Ekranai turi savo juostą (PageHeader), todėl sistemos antraštė nerodoma. */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="new-expense" options={{ headerShown: false }} />
        <Stack.Screen name="expenses/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="edit-expense/[id]" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.bg },
}));
