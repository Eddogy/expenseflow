import { t } from '../i18n/index.ts';

// Input patterns (regex), the same as on the server; the server has the last word.

// Digits are written as [0-9] and not \d: \d in .NET also accepts digits of other scripts, in a browser it does not.

/** A Lithuanian phone in the international format: +370 and 8 digits, e.g. +37061234567. */
export const PHONE = /^\+370[0-9]{8}$/;

/** A Lithuanian IBAN without spaces: "LT" and 18 digits, e.g. LT121000011101001000. */
export const IBAN = /^LT[0-9]{18}$/;

/**
 * IBAN check digits (ISO 13616, mod 97), as on the server.
 * The remainder is calculated digit by digit, because a number of 24 digits does not fit into number.
 */
export function hasValidIbanChecksum(iban: string): boolean {
  const text = iban.replaceAll(' ', '').toUpperCase();
  if (!IBAN.test(text)) return false;
  const digits = [...(text.slice(4) + text.slice(0, 4))].map((c) => (c >= 'A' && c <= 'Z' ? String(c.charCodeAt(0) - 55) : c)).join('');
  let remainder = 0;
  for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}

/** What is wrong with a typed IBAN; undefined – nothing, or the field is empty. Spaces do not matter: people write it in groups of 4. */
export function ibanProblem(typed: string): string | undefined {
  const iban = typed.replaceAll(' ', '').toUpperCase();
  if (iban === '') return undefined;
  if (!IBAN.test(iban)) return t('IBAN: LT and 18 digits.');
  // The mistake is noticed here and not when the bank refuses the transfer
  return hasValidIbanChecksum(iban) ? undefined : t('This IBAN is not valid: the check digits do not match. Check that it was copied correctly.');
}

/** VAT code: "LT" and 9 digits (a company) or 12 (a person). */
export const VAT_CODE = /^LT[0-9]{9}([0-9]{3})?$/;

/** Bank code: 6 letters, 2 letters or digits and sometimes 3 more for the branch. */
export const BIC = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;

/** Company code: exactly 9 digits. */
export const COMPANY_CODE = /^[0-9]{9}$/;

/** A foreign (EU) VAT code: letters of the country and 2–12 letters or digits, e.g. EE102345619, IE9876543W. */
export const EU_VAT_CODE = /^[A-Z]{2}[0-9A-Z]{2,12}$/;

/** A foreign company (register) code: countries write it differently, so only letters, digits and "-", 2–20 characters. */
export const FOREIGN_COMPANY_CODE = /^[0-9A-Z-]{2,20}$/;

/** Is the vendor Lithuanian? The start of the VAT code tells. */
export const isLithuanianVat = (vatCode: string): boolean => vatCode.trim().toUpperCase().startsWith('LT');

/** Project code: PRJ-year-number, e.g. PRJ-2026-001. */
export const PROJECT_CODE = /^PRJ-[0-9]{4}-[0-9]{3}$/;

/** Receipt no.: capital letters, digits, "/" and "-", 3–30 characters. The dash is last in the class, so that it does not mean a range. */
export const RECEIPT_NUMBER = /^[A-Z0-9/-]{3,30}$/;

/** Bank payment no.: like the receipt's, but up to 50 characters. */
export const PAYMENT_REFERENCE = /^[A-Z0-9/-]{3,50}$/;

/** An amount with a comma OR a point and at most 2 digits after it: 12,40 or 12.4. */
export const AMOUNT = /^[0-9]{1,7}([.,][0-9]{1,2})?$/;

/** Password: at least 8 characters, a small and a capital letter, a digit and a special character; as on the server. */
export const PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;

/** Email: something, "@", something, a dot, something (no spaces). A simple check: only a letter can confirm a real address. */
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** The part after "@" of the emails that may register: company.lt. */
export const EMAIL_DOMAIN = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i;

/** Only a work email can register. Each company has its own domain, the server tells it. */
export const isWorkEmail = (email: string, domain: string): boolean => EMAIL.test(email) && email.toLowerCase().endsWith(`@${domain.toLowerCase()}`);
