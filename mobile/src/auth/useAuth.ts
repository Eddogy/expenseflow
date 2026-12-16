import { createContext, useContext } from 'react';

import type { DemoRole } from '@/demo/demoMode';

/** `offline` – žetonas telefone yra, bet serveris nepasiekiamas (paleista be interneto): ne prisijungimo ekranas. */
export type AuthStatus = 'loading' | 'signedIn' | 'signedOut' | 'offline';

export interface AuthState {
  status: AuthStatus;
  signIn: (email: string, password: string) => Promise<void>;
  /** Prisijungimas be serverio (demo režimas): darbuotojas arba vadovas. */
  signInDemo: (role: DemoRole) => Promise<void>;
  signOut: () => Promise<void>;
  /** Pakartoti sesijos atkūrimą („Bandyti dar kartą“ būsenoje `offline`). */
  retry: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth naudojamas be AuthProvider.');
  return state;
}
