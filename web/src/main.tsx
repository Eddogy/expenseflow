// The entry point: connects React to the page and applies the colour theme.
import { StrictMode } from 'react';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { setSessionExpiredHandler } from './api/client.ts';
import { ME_KEY } from './auth/useAuth.ts';
import { startDemo } from './demo/index.ts';
import { onLanguageChange } from './i18n/index.ts';
import { applyTheme, followSystemTheme, initialTheme } from './lib/theme.ts';
// All styles of the website come from this one file.
import './styles/index.css';

// public/theme-init.js sets the theme first (so that the screen does not flash); here we confirm it and follow the system theme.
applyTheme(initialTheme());
followSystemTheme();

// retry: false – when the server is down, show the error at once instead of retrying silently.
const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  // After every successful change the summary, the bell and the menu numbers are refreshed, so forms do not have to do it.
  mutationCache: new MutationCache({ onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['dashboard'] }) }),
});

// When the session ends (401), the user counts as signed out and Guard sends them to /login
setSessionExpiredHandler(() => queryClient.setQueryData(ME_KEY, null));

// Warnings and other texts written by the server arrive again in the new language
onLanguageChange(() => void queryClient.invalidateQueries());

const show = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );

if (startDemo === null) {
  show();
} else {
  // The server starts inside the page, so nobody is signed in yet and there is no need to ask
  queryClient.setQueryData(ME_KEY, null);
  void startDemo().finally(show);
}
