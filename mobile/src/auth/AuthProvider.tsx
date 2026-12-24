import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import * as auth from '@/api/auth';
import { rememberServer, serverAddress } from '@/api/serverAddress';
import { getRefreshToken, onSessionChange } from '@/api/session';
import { forgetReceiptFiles } from '@/lib/receiptFiles';
import { clearOutbox } from '@/offline/outbox';
import { forgetSaved, keepSaved, restoreSaved } from '@/offline/savedData';

import { lastEmail, rememberEmail } from './lastEmail';
import { AuthContext, type AuthState, type AuthStatus } from './useAuth';

const statusAfterRefresh: Record<auth.RefreshResult, AuthStatus> = {
  ok: 'signedIn',
  signedOut: 'signedOut',
  // There is a token, but the server cannot be reached: we offer to try again instead of asking to sign in
  unavailable: 'offline',
};

/** Restoring the session. An unexpected error must not leave "Loading…" forever. */
async function restoreStatus(): Promise<AuthStatus> {
  try {
    return statusAfterRefresh[await auth.refreshSession()];
  } catch {
    return 'offline';
  }
}

/** At the start: with saved data the home screen opens at once, and the first request renews the session in the meantime. */
async function startStatus(hasSavedData: boolean): Promise<AuthStatus> {
  if (hasSavedData && (await getRefreshToken().catch(() => null))) return 'signedIn';
  return restoreStatus();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    const unsubscribe = onSessionChange((signedIn) => {
      setStatus(signedIn ? 'signedIn' : 'signedOut');
      if (signedIn) return;
      // Nothing of the previous person stays in memory or on the phone. Expenses that are not sent yet stay when the session
      // ended by itself: the same person will sign in again (see signIn and signOut below)
      queryClient.clear();
      forgetSaved();
      forgetReceiptFiles();
    });
    const stopSaving = keepSaved(queryClient);
    void startStatus(restoreSaved(queryClient)).then(setStatus);
    return () => {
      unsubscribe();
      stopSaving();
    };
  }, [queryClient]);

  /** "Try again" (state `offline`): shows loading, then tries to restore the session once more. */
  const retry = useCallback(async () => {
    setStatus('loading');
    setStatus(await restoreStatus());
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const person = email.trim().toLowerCase();
    await auth.signIn(email, password, () => {
      if (lastEmail() !== person) clearOutbox(); // somebody else: the unsent expenses are not theirs
      rememberEmail(person);
    });
  }, []);

  const signOut = useCallback(async () => {
    clearOutbox();
    rememberEmail(null);
    await auth.signOut();
  }, []);

  const chooseServer = useCallback(
    (address: string) => {
      if (address === serverAddress()) return;
      clearOutbox();
      rememberEmail(null);
      queryClient.clear();
      rememberServer(address);
    },
    [queryClient],
  );

  const value = useMemo<AuthState>(() => ({ status, signIn, signOut, chooseServer, retry }), [status, signIn, signOut, chooseServer, retry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
