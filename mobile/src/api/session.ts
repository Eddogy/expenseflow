import * as SecureStore from 'expo-secure-store';

import { resolveApiBaseUrl } from './apiUrl';
import type { TokenResponse } from './types';

// The access token is only in memory, the refresh token only in encrypted storage (Android Keystore).

const REFRESH_TOKEN_KEY = 'expenseflow.refreshToken';

let accessToken: string | null = null;
/**
 * The "generation" of the session grows every time the tokens are cleared. A refresh remembers it at the start: if the user
 * signed out while it was waiting, the late result is dropped and does not bring the session back.
 */
let generation = 0;
const listeners = new Set<(signedIn: boolean) => void>();

/**
 * The server address from .env (EXPO_PUBLIC_API_URL). It is not a secret, because it becomes part of the app's code.
 * `process.env.EXPO_PUBLIC_...` is written in full: Expo fills in the value at build time only in this form.
 */
export const apiBaseUrl = resolveApiBaseUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__);

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export function sessionGeneration(): number {
  return generation;
}

/** Saves a new pair of tokens if the session has not been cleared since `startedAt`. Returns false if the result was dropped. */
export async function saveTokens(tokens: TokenResponse, startedAt: number = generation): Promise<boolean> {
  if (startedAt !== generation) return false;
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
  if (startedAt !== generation) {
    // The user signed out while we were writing, so the token we have just saved must not stay on the phone.
    // The value is compared first, so that the token of a new sign-in is not deleted by accident.
    if ((await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)) === tokens.refreshToken) {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    }
    return false;
  }
  accessToken = tokens.accessToken;
  listeners.forEach((listener) => listener(true));
  return true;
}

/**
 * Clears the session on the phone and returns the old refresh token (signing out still has to revoke it on the server).
 * Memory and the generation change at once, before waiting for the storage, so the screen switches without a delay.
 */
export async function clearTokens(): Promise<string | null> {
  generation += 1;
  accessToken = null;
  listeners.forEach((listener) => listener(false));
  const previous = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY).catch(() => null);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  return previous;
}

/** Tells when a user signs in or a session ends (AuthProvider then changes the screen). */
export function onSessionChange(listener: (signedIn: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
