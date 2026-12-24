import type lt from './lt.json';

// Makes t() accept only texts that have a translation
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof lt };
    keySeparator: false;
    nsSeparator: false;
  }
}
