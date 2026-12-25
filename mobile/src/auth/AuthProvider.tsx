import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import * as auth from '@/api/auth';
import { rememberServer, serverAddress } from '@/api/serverAddress';
import { clearTokens, getRefreshToken, onSessionChange } from '@/api/session';
import { isDemonstration } from '@/demo/server';
import { forgetReceiptFiles } from '@/lib/receiptFiles';
import { clearOutbox } from '@/offline/outbox';
import { forgetSaved, keepSaved, restoreSaved } from '@/offline/savedData';

import { askCompanyAccount } from './companyAccount';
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

/** The server knows who it is, and the first screen is not shown yet. */
function welcome(email: string): void {
  const person = email.trim().toLowerCase();
  if (lastEmail() !== person) clearOutbox(); // somebody else: the unsent expenses are not theirs
  rememberEmail(person);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    const unsubscribe = onSessionChange((signedIn) => {
      if (!signedIn) {
        // Nothing of the previous person stays in memory or on the phone. Expenses that are not sent yet stay when the session
        // ended by itself: the same person will sign in again (see signIn and signOut below).
        // Before the screen changes: otherwise what the sign-in screen has just asked the server for would be thrown away too
        queryClient.clear();
        forgetSaved();
        forgetReceiptFiles();
      }
      setStatus(signedIn ? 'signedIn' : 'signedOut');
    });
    const stopSaving = keepSaved(queryClient);
    // The made-up company did not outlive the closing of the app, so there is nothing to come back to: it is made again
    if (isDemonstration(serverAddress())) void clearTokens().catch(() => undefined);
    else void startStatus(restoreSaved(queryClient)).then(setStatus);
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

  const signIn = useCallback((email: string, password: string) => auth.signIn(email, password, () => welcome(email)), []);

  const signInWithCompany = useCallback(async () => {
    const answer = await askCompanyAccount(serverAddress());
    if (answer) await auth.signInWithCode(answer.code, answer.secret, welcome);
  }, []);

  const changePerson = useCallback(async () => {
    clearOutbox();
    rememberEmail(null);
    await auth.signOut();
  }, []);

  const signOut = useCallback(async () => {
    await changePerson();
    if (isDemonstration(serverAddress())) rememberServer(null); // a visitor leaves the made-up company
  }, [changePerson]);

  const chooseServer = useCallback(
    (address: string | null) => {
      if (address === serverAddress()) return;
      clearOutbox();
      rememberEmail(null);
      queryClient.clear();
      rememberServer(address);
    },
    [queryClient],
  );

  const value = useMemo<AuthState>(
    () => ({ status, signIn, signInWithCompany, signOut, changePerson, chooseServer, retry }),
    [status, signIn, signInWithCompany, signOut, changePerson, chooseServer, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
