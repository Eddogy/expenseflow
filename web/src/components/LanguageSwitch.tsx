import { useTranslation } from 'react-i18next';
import { chooseLanguage, currentLanguage, type Language } from '../i18n/index.ts';

// Each language is written in itself, so people find theirs even when the page is in the other one
const languages: readonly { value: Language; short: string; name: string }[] = [
  { value: 'lt', short: 'LT', name: 'Lietuvių' },
  { value: 'en', short: 'EN', name: 'English' },
];

export function LanguageSwitch() {
  useTranslation(); // redraws when the language changes
  const current = currentLanguage();
  return (
    <div className="language-switch" role="group" aria-label="Kalba / Language">
      {languages.map(({ value, short, name }) => (
        <button key={value} type="button" lang={value} aria-pressed={value === current} onClick={() => chooseLanguage(value)}>
          <span aria-hidden="true">{short}</span>
          <span className="visually-hidden">{name}</span>
        </button>
      ))}
    </div>
  );
}
