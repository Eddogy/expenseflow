import { describe, expect, it } from 'vitest';
import { cashReceiptLimit, defaultVatRate, invoiceRecommended, maxVat, vatFromGross, vatReturn } from './vat.ts';

// VAT tests: the answers were calculated by hand as amount × rate / (100 + rate), rounded away from zero
describe('vatFromGross', () => {
  it('€12.10 at 21% → €2.10', () => expect(vatFromGross(12.1, 21)).toBe(2.1));
  it('€0.42 at 12% → €0.05 (0.045 is rounded up)', () => expect(vatFromGross(0.42, 12)).toBe(0.05));
  it('€105 at 5% → €5.00', () => expect(vatFromGross(105, 5)).toBe(5));
  it('a 0% rate → no VAT', () => expect(vatFromGross(50, 0)).toBe(0));
  it('a negative or zero amount → 0', () => expect(vatFromGross(0, 21)).toBe(0));
});

describe('maxVat and the default rate', () => {
  it('the highest VAT is at 21%', () => expect(maxVat(121)).toBe(21));
  it('12% for accommodation, 21% for the others', () => {
    expect(defaultVatRate('Accommodation')).toBe(12);
    expect(defaultVatRate('Meals')).toBe(21);
  });
});

describe('limit for till receipts', () => {
  it('€150 for fuel, €100 for the others', () => {
    expect(cashReceiptLimit('Fuel')).toBe(150);
    expect(cashReceiptLimit('Meals')).toBe(100);
  });
  it('a €160 fuel receipt needs an invoice', () => expect(invoiceRecommended('CashReceipt', 'Fuel', 160)).toBe(true));
  it('exactly at the limit (€100) is still fine', () => expect(invoiceRecommended('CashReceipt', 'Meals', 100)).toBe(false));
  it('a VAT invoice gives no warning', () => expect(invoiceRecommended('VatInvoice', 'Equipment', 500)).toBe(false));
});

// The same cases as on the server (VatCalculatorTests), so that the form and the report never disagree
describe('vatReturn', () => {
  const office = { vatAmount: 21, amount: 121, documentType: 'CashReceipt', category: 'Equipment', buyerNamed: false, vendorVatCode: 'LT1' } as const;
  it.each([
    [{ ...office, documentType: 'VatInvoice' }, 21, 0, 'None'],
    [{ ...office, documentType: 'VatInvoice', category: 'ClientEntertainment' }, 10.5, 0, 'ClientEntertainment'],
    [office, 0, 21, 'NoInvoice'],
    [{ ...office, category: 'ClientEntertainment' }, 0, 10.5, 'NoInvoice'],
    [{ ...office, category: 'Fuel', buyerNamed: true }, 21, 0, 'None'],
    [{ ...office, category: 'Fuel' }, 0, 21, 'BuyerNotNamed'],
    [{ ...office, category: 'Fuel', buyerNamed: true, amount: 150.01 }, 0, 21, 'NoInvoice'],
    [{ ...office, documentType: 'VatInvoice', vendorVatCode: 'EE1' }, 0, 0, 'AnotherCountry'],
    [{ ...office, vatAmount: 0 }, 0, 0, 'None'],
  ] as const)('%o', (question, back, lost, reason) => expect(vatReturn(question)).toEqual({ back, lost, reason }));
});
