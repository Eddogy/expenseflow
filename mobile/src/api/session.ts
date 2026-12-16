import * as SecureStore from 'expo-secure-store';

import { setDemoRole } from '@/demo/demoMode';

import { resolveApiBaseUrl } from './apiUrl';
import type { TokenResponse } from './types';

// Prieigos žetonas laikomas tik atmintyje, atnaujinimo – tik šifruotoje saugykloje (Android Keystore).

const REFRESH_TOKEN_KEY = 'expenseflow.refreshToken';

let accessToken: string | null = null;
/**
 * Sesijos „karta“: didinama kiekvieną kartą išvalant žetonus. Atnaujinimas įsimena kartą pradžioje – jei kol laukė
 * atsakymo naudotojas atsijungė, vėluojantis rezultatas atmetamas ir sesijos nebeprikelia.
 */
let generation = 0;
const listeners = new Set<(signedIn: boolean) => void>();

/**
 * Serverio adresas iš .env (EXPO_PUBLIC_API_URL). Tai ne paslaptis – jis įdedamas į programėlės kodą.
 * `process.env.EXPO_PUBLIC_...` rašomas pilnai: Expo reikšmę įstato kompiliuojant tik tokiu pavidalu.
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

/** Įrašo naują žetonų porą, jei sesija nuo `startedAt` nebuvo išvalyta. Grąžina false, jei rezultatas atmestas. */
export async function saveTokens(tokens: TokenResponse, startedAt: number = generation): Promise<boolean> {
  if (startedAt !== generation) return false;
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
  if (startedAt !== generation) {
    // Atsijungta, kol rašėme į saugyklą: mūsų ką tik įrašytas žetonas telefone likti negali.
    // Lyginame reikšmę, kad netyčia neištrintume jau naujo prisijungimo žetono.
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
 * Išvalo sesiją telefone ir grąžina buvusį atnaujinimo žetoną (jį atsijungiant dar reikia atšaukti serveryje).
 * Atmintis ir karta keičiami iškart, prieš laukiant saugyklos, – ekranas persijungia be delsimo.
 */
export async function clearTokens(): Promise<string | null> {
  generation += 1;
  accessToken = null;
  setDemoRole(null);
  listeners.forEach((listener) => listener(false));
  const previous = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY).catch(() => null);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  return previous;
}

/** Pranešimas, kai naudotojas prisijungia ar sesija baigiasi (AuthProvider persijungia ekraną). */
export function onSessionChange(listener: (signedIn: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
