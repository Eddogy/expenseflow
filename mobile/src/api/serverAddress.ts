// Where the company keeps its ExpenseFlow. Every company has its own server, so the address is typed once, at the first start.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

const KEY = 'expenseflow.server';

// "https://", a name with an optional port, and whatever was copied together with it from the browser
const TYPED = /^(?:(https?):\/\/)?([\p{L}\p{N}.-]+(?::\d{1,5})?)(?:[/?#].*)?$/iu;

/** An address inside a home or an office, which the internet does not reach. */
const PRIVATE = /^(localhost|127(\.\d{1,3}){3}|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}|[^.]+|.+\.(local|lan|internal))(:\d+)?$/i;

/**
 * What a person typed → the addresses to try, in this order. Empty – this cannot be an address.
 * Passwords never travel open over the internet: only a private address, for trying the app out, may do without https.
 */
export function addressesToTry(typed: string): string[] {
  const match = TYPED.exec(typed.trim());
  const host = match?.[2]?.toLowerCase();
  if (!match || !host || !/[\p{L}\p{N}]/u.test(host)) return [];
  const secure = `https://${host}`;
  if (!PRIVATE.test(host)) return [secure];
  const open = `http://${host}`;
  const scheme = match[1]?.toLowerCase();
  return scheme === 'https' ? [secure] : scheme === 'http' ? [open] : [secure, open];
}

/**
 * An app made for one company can have the address inside it, and then nobody is asked.
 * `process.env.EXPO_PUBLIC_...` is written in full: Expo fills in the value at build time only in this form.
 */
const builtIn = addressesToTry(process.env.EXPO_PUBLIC_API_URL ?? '')[0] ?? null;

function saved(): string | null {
  try {
    return SecureStore.getItem(KEY);
  } catch {
    return null; // the storage is not available: the app asks again
  }
}

let current = builtIn ?? saved();
const listeners = new Set<() => void>();

export const canChooseServer = builtIn === null;

/** The address without "/" at the end, for example "https://expenses.company.lt". Empty until it is chosen. */
export function serverAddress(): string {
  return current ?? '';
}

export function rememberServer(address: string | null): void {
  current = address;
  void (address === null ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, address)).catch(() => undefined);
  listeners.forEach((listener) => listener());
}

/** The same as `serverAddress`, but a screen is drawn again when it changes. */
export function useServerAddress(): string {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, serverAddress);
}

/** Makes something once for each address, so that a client always talks to the server that is chosen now. */
export function forServer<T>(make: (address: string) => T): () => T {
  let made: { address: string; value: T } | null = null;
  return () => {
    const address = serverAddress();
    if (made?.address !== address) made = { address, value: make(address) };
    return made.value;
  };
}
