// Two languages, English and Lithuanian.
// The English text itself is the key: t('Save'). The code reads like the screen, and English needs no file of its own
// (en.json holds only the forms that change with a number or a person). A key missing from lt.json is a compile error.
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import lt from './lt.json';

export type Language = 'en' | 'lt';

/** A text that exists in both languages; for texts kept in constants and translated when shown. */
export type TextKey = Exclude<keyof typeof lt, `${string}_${'one' | 'few' | 'many' | 'other'}`>;

const storageKey = 'expenseflow-language';

/** The person's own choice, otherwise Lithuanian for a Lithuanian browser and English for everyone else. */
function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'en' || saved === 'lt') return saved;
  } catch {
    // Storage can be blocked in a private window
  }
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('lt') ? 'lt' : 'en';
}

void i18next.use(initReactI18next).init({
  lng: initialLanguage(),
  fallbackLng: 'en',
  resources: { en: { translation: en }, lt: { translation: lt } },
  keySeparator: false, // keys are sentences, so dots and colons are ordinary characters
  nsSeparator: false,
  interpolation: { escapeValue: false }, // React escapes everything it shows
  initAsync: false, // the texts are part of the bundle, nothing to wait for
});

/** For code outside components (formatting, validation). Components use useTranslation, so they redraw on a change. */
export const t = i18next.t.bind(i18next);

export function currentLanguage(): Language {
  return i18next.language === 'lt' ? 'lt' : 'en';
}

/** Numbers and month names follow the language; dates stay yyyy-MM-dd in both, which nobody can misread. */
export function currentLocale(): string {
  return currentLanguage() === 'lt' ? 'lt-LT' : 'en-IE'; // English as written in the euro area: €1,234.50
}

export function chooseLanguage(language: Language): void {
  void i18next.changeLanguage(language);
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Not remembered, but this visit is in the chosen language
  }
}

export function onLanguageChange(handler: () => void): void {
  i18next.on('languageChanged', handler);
}

// Screen readers and the browser's own spell checker look at <html lang>
if (typeof document !== 'undefined') {
  const mark = () => {
    document.documentElement.lang = currentLanguage();
  };
  mark();
  onLanguageChange(mark);
}
