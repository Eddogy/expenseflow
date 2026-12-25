import type { Person, PersonRequest } from '@/api/types';
import { t } from '@/i18n';

// The same rules as on the server; the server has the last word. [0-9] and not \d, which in .NET also means digits of other scripts.

const PHONE = /^\+370[0-9]{8}$/;
const IBAN = /^LT[0-9]{18}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface PersonFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  iban: string;
  hireDate: string;
  managerId: string;
  isActive: boolean;
}

export const personFormFrom = (person: Person | undefined, email = ''): PersonFormValues => ({
  firstName: person?.firstName ?? '',
  lastName: person?.lastName ?? '',
  email: person?.email ?? email,
  phone: person?.phone ?? '',
  position: person?.position ?? '',
  department: person?.department ?? '',
  iban: person?.iban ?? '',
  hireDate: person?.hireDate ?? '',
  managerId: person?.managerId == null ? '' : String(person.managerId),
  isActive: person?.isActive ?? true,
});

const withoutSpaces = (text: string) => text.replace(/\s/g, '');

export const toPersonRequest = (v: PersonFormValues): PersonRequest => ({
  firstName: v.firstName.trim(),
  lastName: v.lastName.trim(),
  email: v.email.trim().toLowerCase(),
  phone: withoutSpaces(v.phone) || null,
  position: v.position.trim(),
  department: v.department.trim(),
  iban: withoutSpaces(v.iban).toUpperCase() || null,
  hireDate: v.hireDate || null,
  managerId: v.managerId === '' ? null : Number(v.managerId),
  isActive: v.isActive,
});

export const checkLength = (what: string, max: number) => (value: string) =>
  (value.trim().length >= 2 && value.trim().length <= max) || t('{{what}}: 2 to {{max}} characters.', { what, max });

export function checkEmail(value: string): true | string {
  if (value.trim() === '') return t('Enter the email.');
  return EMAIL.test(value.trim()) || t('This email address is not valid.');
}

export const checkPhone = (value: string): true | string => value.trim() === '' || PHONE.test(withoutSpaces(value)) || t('Phone: +370 and 8 digits.');

/** The check digits (ISO 13616) are worked out digit by digit: a number of 24 digits does not fit into `number`. */
function hasRightCheckDigits(iban: string): boolean {
  const digits = [...(iban.slice(4) + iban.slice(0, 4))].map((c) => (c >= 'A' ? String(c.charCodeAt(0) - 55) : c)).join('');
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}

/** A mistake is noticed here, and not when the bank refuses the transfer. */
export function checkIban(value: string): true | string {
  const iban = withoutSpaces(value).toUpperCase();
  if (iban === '') return true;
  if (!IBAN.test(iban)) return t('IBAN: LT and 18 digits.');
  return hasRightCheckDigits(iban) || t('This IBAN is not valid: the check digits do not match. Check that it was copied correctly.');
}
