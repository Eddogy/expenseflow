// Įėjimo taškas: prijungia React prie puslapio ir pritaiko spalvų temą.
import { StrictMode } from 'react';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { setSessionExpiredHandler } from './api/client.ts';
import { ME_KEY } from './auth/useAuth.ts';
import { applyTheme, followSystemTheme, initialTheme } from './lib/theme.ts';
// Visi svetainės stiliai – viename faile; importuojamas tik čia.
import './site.css';

// Temą pirmąkart nustato public/theme-init.js (kad ekranas nemirktelėtų); čia patvirtiname ir sekame sistemos temą.
applyTheme(initialTheme());
followSystemTheme();

// retry: false – serveriui neveikiant iškart rodome klaidą, o ne tyliai kartojame.
const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  // Po kiekvieno sėkmingo pakeitimo atnaujiname suvestinę, varpelį ir meniu skaičius – nereikia to kartoti kiekvienoje formoje.
  mutationCache: new MutationCache({ onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['dashboard'] }) }),
});

// Sesijai pasibaigus (401) naudotojas laikomas atsijungusiu – Guard nukreips į /login
setSessionExpiredHandler(() => queryClient.setQueryData(ME_KEY, null));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
