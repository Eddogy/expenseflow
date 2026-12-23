import { describe, expect, it } from 'vitest';
import { AMOUNT, COMPANY_CODE, EMAIL, EU_VAT_CODE, FOREIGN_COMPANY_CODE, hasValidIbanChecksum, IBAN, isLithuanianVat, PASSWORD, PAYMENT_REFERENCE, PHONE, PROJECT_CODE, RECEIPT_NUMBER, VAT_CODE, isWorkEmail } from './patterns.ts';

// Valid and invalid values for each expression: [expression, value, should it match].
describe('regular expressions', () => {
  it.each([
    // Phone: +370 and 8 digits
    [PHONE, '+37061234567', true],
    [PHONE, '861234567', false], // be +370
    [PHONE, '+3706123456', false], // too short
    [PHONE, '+370612345678', false], // too long

    // IBAN: LT and 18 digits, no spaces
    [IBAN, 'LT121000011101001000', true],
    [IBAN, 'LT12 1000 0111 0100 1000', false], // with spaces
    [IBAN, 'DE121000011101001000', false], // not LT
    [IBAN, 'lt121000011101001000', false], // small letters

    // VAT code: LT + 9 or 12 digits
    [VAT_CODE, 'LT100001234', true],
    [VAT_CODE, 'LT100001234567', true],
    [VAT_CODE, 'LT1000012345', false], // 10 digits: neither 9 nor 12
    [VAT_CODE, '100001234', false], // be LT

    // Company code: 9 digits
    [COMPANY_CODE, '123456789', true],
    [COMPANY_CODE, '12345678', false],
    [COMPANY_CODE, '12345678A', false],

    // Project code: PRJ-year-number
    [PROJECT_CODE, 'PRJ-2026-001', true],
    [PROJECT_CODE, 'PRJ-26-001', false],
    [PROJECT_CODE, 'prj-2026-001', false],

    // Receipt no.: capital letters, digits, "/" and "-", 3–30 characters
    [RECEIPT_NUMBER, 'CK-2026/0412', true],
    [RECEIPT_NUMBER, 'ck-1', false], // small letters and too short
    [RECEIPT_NUMBER, 'AB', false], // too short
    [RECEIPT_NUMBER, 'CK 2026', false], // a space

    // Payment no.
    [PAYMENT_REFERENCE, 'PAV-2026-15', true],
    [PAYMENT_REFERENCE, 'pav 1', false],

    // Amount: a comma OR a point, at most 2 digits after it
    [AMOUNT, '12,40', true],
    [AMOUNT, '12.4', true],
    [AMOUNT, '12', true],
    [AMOUNT, '12,345', false], // 3 decimals
    [AMOUNT, '-5', false], // no minus
    [AMOUNT, '12,', false],

    // Password: ≥ 8, a small letter, a capital letter, a digit, a special character
    [PASSWORD, 'Expense123!', true],
    [PASSWORD, 'expense123!', false], // no capital letter
    [PASSWORD, 'Expense123', false], // no special character
    [PASSWORD, 'EXPENSE123!', false], // no small letter
    [PASSWORD, 'Exp1!', false], // too short

    // Email
    [EMAIL, 'vardas@pastas.lt', true],
    [EMAIL, 'vardas@pastas', false], // no dot after "@"
    [EMAIL, 'vardas pastas@x.lt', false], // a space

    // Foreign (EU) VAT code: 2 letters of the country and 2–12 letters or digits
    [EU_VAT_CODE, 'EE102345619', true], // Estija
    [EU_VAT_CODE, 'IE9876543W', true], // Ireland, with a letter at the end
    [EU_VAT_CODE, 'LV40003245999', true], // Latvija
    [EU_VAT_CODE, 'E102345619', false], // only one letter of the country
    [EU_VAT_CODE, 'EE 1023', false], // a space

    // Foreign company code: letters, digits and "-", 2–20 characters
    [FOREIGN_COMPANY_CODE, '14532091', true],
    [FOREIGN_COMPANY_CODE, 'HRB-12345', true],
    [FOREIGN_COMPANY_CODE, 'A', false], // too short
    [FOREIGN_COMPANY_CODE, '123 456', false], // a space

  ])('%s: "%s" → %s', (pattern, value, expected) => {
    expect(pattern.test(value)).toBe(expected);
  });
});

describe('isWorkEmail', () => {
  it.each([
    ['vardas.pavarde@logitera.lt', true],
    ['Vardas@LOGITERA.lt', true],
    ['vardas@gmail.com', false],
    ['vardas@logitera.lt.evil.com', false], // a foreign domain attached at the end
    ['vardas@kitalogitera.lt', false], // or at the start
    ['@logitera.lt', false],
  ])('%s → %s', (email, expected) => {
    expect(isWorkEmail(email, 'logitera.lt')).toBe(expected);
  });
});

// The country by the VAT code: strict rules for Lithuanian ones, the EU format for others
describe('isLithuanianVat', () => {
  it('a number starting with LT is Lithuanian, whatever the letter case or spaces', () => {
    expect(isLithuanianVat('LT100001234')).toBe(true);
    expect(isLithuanianVat(' lt100001234')).toBe(true);
  });
  it('another country is not Lithuanian', () => {
    expect(isLithuanianVat('EE102345619')).toBe(false);
  });
});

// IBAN check digits (mod 97)
describe('hasValidIbanChecksum', () => {
  it.each([
    ['LT121000011101001000', true],
    ['LT12 1000 0111 0100 1000', true], // spaces do not matter
    ['lt121000011101001000', true], // small letters become capitals
    ['LT121000011101001001', false], // the last digit is changed
    ['LT211000011101001000', false], // the check digits are swapped
    ['LT12100001110100100', false], // too short
  ])('%s → %s', (iban, expected) => {
    expect(hasValidIbanChecksum(iban)).toBe(expected);
  });
});
