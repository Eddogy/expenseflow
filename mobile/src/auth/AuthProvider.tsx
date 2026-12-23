import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { refreshSession, signIn, signOut, type RefreshResult } from '@/api/auth';
import { onSessionChange } from '@/api/session';

import { AuthContext, type AuthState, type AuthStatus } from './useAuth';

const statusAfterRefresh: Record<RefreshResult, AuthStatus> = {
  ok: 'signedIn',
  signedOut: 'signedOut',
  // There is a token, but the server cannot be reached: we offer to try again instead of asking to sign in.
  unavailable: 'offline',
};

/** Restoring the session. An unexpected error must not leave "Loading…" forever. */
async function restoreStatus(): Promise<AuthStatus> {
  try {
    return statusAfterRefresh[await refreshSession()];
  } catch {
    return 'offline';
  }
}

/** Session: at start the app tries to refresh the stored tokens; without a token it shows the sign-in screen. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    const unsubscribe = onSessionChange((signedIn) => {
      setStatus(signedIn ? 'signedIn' : 'signedOut');
      // After signing out, no data of the previous user stays in the cache.
      if (!signedIn) queryClient.clear();
    });
    void restoreStatus().then(setStatus);
    return unsubscribe;
  }, [queryClient]);

  /** "Try again" (state `offline`): shows loading, then tries to restore the session once more. */
  const retry = useCallback(async () => {
    setStatus('loading');
    setStatus(await restoreStatus());
  }, []);

  const value = useMemo<AuthState>(() => ({ status, signIn, signOut, retry }), [status, retry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
