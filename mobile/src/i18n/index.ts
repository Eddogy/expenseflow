// Two languages, the same way as on the website: the English text itself is the key, Lithuanian is in lt.json.
import * as SecureStore from 'expo-secure-store';
import i18next, { changeLanguage, t, use as extend } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import lt from './lt.json';
import './pluralRules';

export type Language = 'en' | 'lt';

/** Each language is called by its own name, so that everybody finds theirs. */
export const languages: readonly { value: Language; short: string; label: string }[] = [
  { value: 'lt', short: 'LT', label: 'Lietuvių' },
  { value: 'en', short: 'EN', label: 'English' },
];

/** A text that exists in both languages; for texts kept in constants and translated when shown. */
export type TextKey = Exclude<keyof typeof lt, `${string}_${'one' | 'few' | 'many' | 'other'}`>;

const STORAGE_KEY = 'expenseflow.language';

/** The person's own choice, otherwise the language of the phone: Lithuanian or, for all others, English. */
function initialLanguage(): Language {
  try {
    const saved = SecureStore.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'lt') return saved;
  } catch {
    // The storage is not available: the phone decides
  }
  return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('lt') ? 'lt' : 'en';
}

void extend(initReactI18next).init({
  lng: initialLanguage(),
  fallbackLng: 'en',
  resources: { en: { translation: en }, lt: { translation: lt } },
  keySeparator: false, // keys are sentences, so dots and colons are ordinary characters
  nsSeparator: false,
  interpolation: { escapeValue: false }, // <Text> shows plain text, there is no HTML to protect
  initAsync: false, // the texts are part of the app, nothing to wait for
});

// For code outside components (formatting, validation). Components use useTranslation, so they redraw on a change.
export { t };

export function currentLanguage(): Language {
  return i18next.language === 'lt' ? 'lt' : 'en';
}

export function chooseLanguage(language: Language): void {
  void changeLanguage(language);
  SecureStore.setItemAsync(STORAGE_KEY, language).catch(() => undefined); // not remembered, but works until the app is closed
}
