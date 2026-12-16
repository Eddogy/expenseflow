import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { refreshSession, signIn, signInDemo, signOut, type RefreshResult } from '@/api/auth';
import { onSessionChange } from '@/api/session';

import { AuthContext, type AuthState, type AuthStatus } from './useAuth';

const statusAfterRefresh: Record<RefreshResult, AuthStatus> = {
  ok: 'signedIn',
  signedOut: 'signedOut',
  // Žetonas yra, bet serveris nepasiekiamas – neišmetame į prisijungimą, siūlome bandyti dar kartą.
  unavailable: 'offline',
};

/** Sesijos atkūrimas; netikėta klaida neturi palikti „Įkeliama…“ be galo. */
async function restoreStatus(): Promise<AuthStatus> {
  try {
    return statusAfterRefresh[await refreshSession()];
  } catch {
    return 'offline';
  }
}

/** Sesija: paleidus programėlę bandoma atnaujinti žetonus iš saugyklos; žetono nėra – prisijungimo ekranas. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    const unsubscribe = onSessionChange((signedIn) => {
      setStatus(signedIn ? 'signedIn' : 'signedOut');
      // Atsijungus – kito naudotojo duomenų talpykloje nelieka.
      if (!signedIn) queryClient.clear();
    });
    void restoreStatus().then(setStatus);
    return unsubscribe;
  }, [queryClient]);

  /** „Bandyti dar kartą“ (būsena `offline`): rodomas įkėlimas, tada bandoma atkurti sesiją iš naujo. */
  const retry = useCallback(async () => {
    setStatus('loading');
    setStatus(await restoreStatus());
  }, []);

  const value = useMemo<AuthState>(() => ({ status, signIn, signInDemo, signOut, retry }), [status, retry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
