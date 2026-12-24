import { createContext, useContext } from 'react';

/** `offline` – the phone has a token, but the server cannot be reached (started without internet): not the sign-in screen. */
export type AuthStatus = 'loading' | 'signedIn' | 'signedOut' | 'offline';

export interface AuthState {
  status: AuthStatus;
  signIn: (email: string, password: string) => Promise<void>;
  /** In the browser of the phone, with the account the company has given. */
  signInWithCompany: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Another company: nothing of the previous one may go there. Null – the app asks for the address. */
  chooseServer: (address: string | null) => void;
  /** Restore the session again ("Try again" in the state `offline`). */
  retry: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth is used outside AuthProvider.');
  return state;
}
