import * as SecureStore from 'expo-secure-store';

const KEY = 'expenseflow.email';

/** Who used the app the last time. After a session ends by itself, the person only has to enter the password. */
export function lastEmail(): string {
  try {
    return SecureStore.getItem(KEY) ?? '';
  } catch {
    return ''; // the storage is not available: the field is simply empty
  }
}

export function rememberEmail(email: string | null): void {
  void (email === null ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, email)).catch(() => undefined);
}
