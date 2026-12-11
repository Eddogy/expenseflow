import { describe, expect, it } from 'vitest';
import { AMOUNT, COMPANY_CODE, EMAIL, EU_VAT_CODE, FOREIGN_COMPANY_CODE, hasValidIbanChecksum, IBAN, isLithuanianVat, PASSWORD, PAYMENT_REFERENCE, PHONE, PROJECT_CODE, RECEIPT_NUMBER, VAT_CODE, WORK_EMAIL } from './patterns.ts';

// Kiekvienai išraiškai – tinkamos ir netinkamos reikšmės: [išraiška, reikšmė, ar turi tikti].
describe('reguliariosios išraiškos', () => {
  it.each([
    // Telefonas: +370 ir 8 skaitmenys
    [PHONE, '+37061234567', true],
    [PHONE, '861234567', false], // be +370
    [PHONE, '+3706123456', false], // per trumpas
    [PHONE, '+370612345678', false], // per ilgas

    // IBAN: LT ir 18 skaitmenų, be tarpų
    [IBAN, 'LT121000011101001000', true],
    [IBAN, 'LT12 1000 0111 0100 1000', false], // su tarpais
    [IBAN, 'DE121000011101001000', false], // ne LT
    [IBAN, 'lt121000011101001000', false], // mažosios raidės

    // PVM kodas: LT + 9 arba 12 skaitmenų
    [VAT_CODE, 'LT100001234', true],
    [VAT_CODE, 'LT100001234567', true],
    [VAT_CODE, 'LT1000012345', false], // 10 skaitmenų – nei 9, nei 12
    [VAT_CODE, '100001234', false], // be LT

    // Įmonės kodas: 9 skaitmenys
    [COMPANY_CODE, '123456789', true],
    [COMPANY_CODE, '12345678', false],
    [COMPANY_CODE, '12345678A', false],

    // Projekto kodas: PRJ-metai-numeris
    [PROJECT_CODE, 'PRJ-2026-001', true],
    [PROJECT_CODE, 'PRJ-26-001', false],
    [PROJECT_CODE, 'prj-2026-001', false],

    // Čekio Nr.: didžiosios raidės, skaitmenys, „/“ ir „-“, 3–30 ženklų
    [RECEIPT_NUMBER, 'CK-2026/0412', true],
    [RECEIPT_NUMBER, 'ck-1', false], // mažosios raidės ir per trumpas
    [RECEIPT_NUMBER, 'AB', false], // per trumpas
    [RECEIPT_NUMBER, 'CK 2026', false], // tarpas

    // Mokėjimo Nr.
    [PAYMENT_REFERENCE, 'PAV-2026-15', true],
    [PAYMENT_REFERENCE, 'pav 1', false],

    // Suma: kablelis ARBA taškas, ne daugiau kaip 2 skaitmenys po jo
    [AMOUNT, '12,40', true],
    [AMOUNT, '12.4', true],
    [AMOUNT, '12', true],
    [AMOUNT, '12,345', false], // 3 skaitmenys po kablelio
    [AMOUNT, '-5', false], // minuso nėra
    [AMOUNT, '12,', false],

    // Slaptažodis: ≥ 8, mažoji, didžioji, skaitmuo, specialusis ženklas
    [PASSWORD, 'Expense123!', true],
    [PASSWORD, 'expense123!', false], // be didžiosios
    [PASSWORD, 'Expense123', false], // be specialaus ženklo
    [PASSWORD, 'EXPENSE123!', false], // be mažosios
    [PASSWORD, 'Exp1!', false], // per trumpas

    // El. paštas
    [EMAIL, 'vardas@pastas.lt', true],
    [EMAIL, 'vardas@pastas', false], // be taško po „@“
    [EMAIL, 'vardas pastas@x.lt', false], // tarpas

    // Užsienio (ES) PVM kodas: 2 šalies raidės ir 2–12 raidžių ar skaitmenų
    [EU_VAT_CODE, 'EE102345619', true], // Bolt (Estija)
    [EU_VAT_CODE, 'IE9876543W', true], // Ryanair (Airija) – su raide gale
    [EU_VAT_CODE, 'LV40003245999', true], // airBaltic (Latvija)
    [EU_VAT_CODE, 'E102345619', false], // tik viena šalies raidė
    [EU_VAT_CODE, 'EE 1023', false], // tarpas

    // Užsienio įmonės kodas: raidės, skaitmenys ir „-“, 2–20 ženklų
    [FOREIGN_COMPANY_CODE, '14532091', true],
    [FOREIGN_COMPANY_CODE, 'HRB-12345', true],
    [FOREIGN_COMPANY_CODE, 'A', false], // per trumpas
    [FOREIGN_COMPANY_CODE, '123 456', false], // tarpas

    // Darbo el. paštas (R20): tik expenseflow.lt
    [WORK_EMAIL, 'vardas.pavarde@expenseflow.lt', true],
    [WORK_EMAIL, 'vardas@gmail.com', false],
    [WORK_EMAIL, 'vardas@expenseflow.lt.evil.com', false], // „prikabintas“ svetimas domenas
    [WORK_EMAIL, 'vardas@expenseflowXlt', false], // taškas turi būti tikras taškas
  ])('%s: „%s“ → %s', (pattern, value, expected) => {
    expect(pattern.test(value)).toBe(expected);
  });
});

// Šalies nustatymas pagal PVM kodą: lietuviškiems taikomos griežtos taisyklės, kitiems – ES formatas
describe('isLithuanianVat', () => {
  it('LT pradžia – lietuviškas (nesvarbu didžiosios ar mažosios, tarpai)', () => {
    expect(isLithuanianVat('LT100001234')).toBe(true);
    expect(isLithuanianVat(' lt100001234')).toBe(true);
  });
  it('kita šalis – ne lietuviškas', () => {
    expect(isLithuanianVat('EE102345619')).toBe(false);
  });
});

// IBAN kontroliniai skaitmenys (mod 97) – tie patys pavyzdžiai kaip serverio teste (SimulatedBankTests)
describe('hasValidIbanChecksum', () => {
  it.each([
    ['LT121000011101001000', true],
    ['LT12 1000 0111 0100 1000', true], // tarpai nesvarbūs
    ['lt121000011101001000', true], // mažosios raidės paverčiamos didžiosiomis
    ['LT121000011101001001', false], // pakeistas paskutinis skaitmuo
    ['LT211000011101001000', false], // sukeisti kontroliniai skaitmenys
    ['LT12100001110100100', false], // per trumpas
  ])('%s → %s', (iban, expected) => {
    expect(hasValidIbanChecksum(iban)).toBe(expected);
  });
});
