import type { TextKey } from '@/i18n';

// The people of the made-up company a visitor can be, in the order an expense travels. The same as on the website.

export interface SamplePerson {
  email: string;
  name: string;
  /** In Lithuanian the word depends on whether it is a man or a woman. */
  job: TextKey;
  does: TextKey;
}

export const samplePeople: readonly SamplePerson[] = [
  { email: 'paulius.jankauskas@logitera.lt', name: 'Paulius Jankauskas', job: 'Employee', does: 'Hands in a receipt and waits for the money.' },
  { email: 'egle.petrauskiene@logitera.lt', name: 'Eglė Petrauskienė', job: 'Manager_she', does: 'Approves, asks a question or sends it back.' },
  { email: 'gabija.zukauskiene@logitera.lt', name: 'Gabija Žukauskienė', job: 'Accountant_she', does: 'Pays through the bank and closes the month.' },
  { email: 'tomas.kazlauskas@logitera.lt', name: 'Tomas Kazlauskas', job: 'Director', does: 'Decides about the managers’ own expenses.' },
  { email: 'lukas.butkus@logitera.lt', name: 'Lukas Butkus', job: 'Administrator', does: 'Invites people and gives them rights.' },
];
