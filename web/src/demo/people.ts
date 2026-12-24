import type { TextKey } from '../i18n/index.ts';
import type { Role } from '../api/types.ts';

// The people of the sample company a visitor can be. They are in the order an expense travels.

export interface Person {
  email: string;
  name: string;
  role: Role;
  does: TextKey;
}

export const people: readonly Person[] = [
  { email: 'paulius.jankauskas@logitera.lt', name: 'Paulius Jankauskas', role: 'Employee', does: 'Hands in a receipt and waits for the money.' },
  { email: 'egle.petrauskiene@logitera.lt', name: 'Eglė Petrauskienė', role: 'Manager', does: 'Approves, asks a question or sends it back.' },
  { email: 'gabija.zukauskiene@logitera.lt', name: 'Gabija Žukauskienė', role: 'Accountant', does: 'Pays through the bank and closes the month.' },
  { email: 'tomas.kazlauskas@logitera.lt', name: 'Tomas Kazlauskas', role: 'Manager', does: 'The director: decides about the managers’ own expenses.' },
  { email: 'lukas.butkus@logitera.lt', name: 'Lukas Butkus', role: 'Administrator', does: 'Invites people, gives rights, sees who did what.' },
];
