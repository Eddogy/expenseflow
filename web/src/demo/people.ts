import type { TextKey } from '../i18n/index.ts';

// The people of the sample company a visitor can be. They are in the order an expense travels.

export interface Person {
  email: string;
  name: string;
  /** In Lithuanian the word depends on whether it is a man or a woman. */
  job: TextKey;
  does: TextKey;
}

export const people: readonly Person[] = [
  { email: 'paulius.jankauskas@logitera.lt', name: 'Paulius Jankauskas', job: 'Employee', does: 'Hands in a receipt and waits for the money.' },
  { email: 'egle.petrauskiene@logitera.lt', name: 'Eglė Petrauskienė', job: 'Manager_she', does: 'Approves, asks a question or sends it back.' },
  { email: 'gabija.zukauskiene@logitera.lt', name: 'Gabija Žukauskienė', job: 'Accountant_she', does: 'Pays through the bank and closes the month.' },
  { email: 'tomas.kazlauskas@logitera.lt', name: 'Tomas Kazlauskas', job: 'Manager', does: 'The director: decides about the managers’ own expenses.' },
  { email: 'lukas.butkus@logitera.lt', name: 'Lukas Butkus', job: 'Administrator', does: 'Invites people, gives rights, sees who did what.' },
];
