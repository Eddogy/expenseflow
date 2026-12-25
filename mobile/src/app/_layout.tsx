// The root layout: screens of the app for a signed-in user, the sign-in screen for everyone else.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { canChooseServer, useServerAddress } from '@/api/serverAddress';
import { AuthProvider } from '@/auth/AuthProvider';
import { useAuth } from '@/auth/useAuth';
import { FeedbackProvider } from '@/components/Feedback';
import { OfflineScreen } from '@/components/OfflineScreen';
import { DemoServer } from '@/demo/DemoServer';
import { isDemonstration } from '@/demo/server';
import { fontFiles, makeStyles, ThemeProvider, useTheme } from '@/theme';

// The receipt of the start stays until there is something to show, so there is no empty screen in between
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

// Only the font files in use, to keep the app small.
const fonts = {
  [fontFiles.regular]: require('@expo-google-fonts/ibm-plex-sans/400Regular/IBMPlexSans_400Regular.ttf'),
  [fontFiles.medium]: require('@expo-google-fonts/ibm-plex-sans/500Medium/IBMPlexSans_500Medium.ttf'),
  [fontFiles.semibold]: require('@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.ttf'),
  [fontFiles.bold]: require('@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf'),
  [fontFiles.mono]: require('@expo-google-fonts/ibm-plex-mono/500Medium/IBMPlexMono_500Medium.ttf'),
  [fontFiles.monoBold]: require('@expo-google-fonts/ibm-plex-mono/700Bold/IBMPlexMono_700Bold.ttf'),
};

export default function RootLayout() {
  // Nothing is shown while the fonts load, so that the text does not jump to another font.
  // If they fail to load, the phone's own font is used.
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

/** Screens: home for a signed-in user, only sign-in for others (Stack.Protected). */
function RootStack() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { status, retry, signOut } = useAuth();
  const server = useServerAddress();

  useEffect(() => {
    if (status === 'loading') return;
    // Night hides it as soon as the first screen is drawn (hidden here, a bright empty screen would flash in between).
    // This is only for the case when something goes wrong and there is no Night
    const timer = setTimeout(() => SplashScreen.hide(), 1500);
    return () => clearTimeout(timer);
  }, [status]);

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
  const isTrying = isDemonstration(server);
  return (
    <>
      {/* Every screen begins with a black part, so the clock and the battery are light in both themes */}
      <StatusBar style="light" />
      {/* The screens draw their own top (Night), so the system one is hidden */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="search" options={{ animation: 'fade' }} />
          <Stack.Screen name="new-expense" />
          <Stack.Screen name="trip" />
          <Stack.Screen name="expenses/[id]" />
          <Stack.Screen name="edit-expense/[id]" />
          <Stack.Screen name="approvals" />
          <Stack.Screen name="team-report" />
          <Stack.Screen name="payments" />
          <Stack.Screen name="orders/[id]" />
          <Stack.Screen name="month-report" />
          <Stack.Screen name="people/index" />
          <Stack.Screen name="people/new" />
          <Stack.Screen name="people/[id]" />
          <Stack.Screen name="edit-person/[id]" />
          <Stack.Screen name="audit" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn && server !== '' && !isTrying}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn && isTrying}>
          <Stack.Screen name="demonstration" options={{ animation: 'fade' }} />
        </Stack.Protected>
        {/* Without an address there is nobody to sign in to, so this is then the only screen */}
        <Stack.Protected guard={!signedIn && !isTrying && canChooseServer}>
          <Stack.Screen name="server" />
        </Stack.Protected>
      </Stack>
      {isTrying && <DemoServer />}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.bg },
}));
