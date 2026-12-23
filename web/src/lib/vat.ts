import type { DocumentType, ExpenseCategory, VatLoss } from '../api/types.ts';

// VAT calculation and the limit of a till receipt; the server calculates the final amount (VatCalculator).

/** VAT rates allowed in Lithuania (%): standard 21, accommodation 12, some goods 5, not taxed 0. */
export const VAT_RATES = [21, 12, 5, 0] as const;

/** The default rate of a category: 12% for accommodation, 21% for the others (a person can change it). */
export function defaultVatRate(category: ExpenseCategory): number {
  return category === 'Accommodation' ? 12 : 21;
}

/**
 * VAT from an amount with VAT: amount × rate / (100 + rate), rounded away from zero. E.g. €12.10 and 21% → €2.10.
 * Calculated in whole cents: with fractions 0.045 would become 0.04499… and round down to 0.04.
 */
export function vatFromGross(gross: number, rate: number): number {
  if (rate <= 0 || gross <= 0) return 0;
  const numerator = Math.round(gross * 100) * rate; // cents × rate is a whole number
  const denominator = 100 + rate;
  const whole = Math.floor(numerator / denominator);
  const remainder = numerator - whole * denominator;
  // Remainder ≥ half of the divisor → round up (for positive numbers this is "away from zero")
  return (remainder * 2 >= denominator ? whole + 1 : whole) / 100;
}

/** The largest possible VAT is by the highest rate (21%); VAT typed by hand cannot be more. */
export function maxVat(gross: number): number {
  return vatFromGross(gross, 21);
}

/** A till receipt proves an expense only up to this amount with VAT (€150 for fuel, €100 for the others). */
export function cashReceiptLimit(category: ExpenseCategory): number {
  return category === 'Fuel' ? 150 : 100;
}

/** Can the receipt name the buyer and so replace an invoice? By law only a fuel receipt up to the limit can. */
export function canNameBuyer(documentType: DocumentType, category: ExpenseCategory | '', amount: number | null): boolean {
  return documentType === 'CashReceipt' && category === 'Fuel' && (amount === null || Math.round(amount * 100) <= cashReceiptLimit('Fuel') * 100);
}

interface VatQuestion {
  vatAmount: number;
  amount: number;
  documentType: DocumentType;
  category: ExpenseCategory;
  buyerNamed: boolean;
  vendorVatCode: string;
}

/** How much VAT the company gets back, how much it loses because of the document, and why. The same rules as VatCalculator.ReturnOf. */
export function vatReturn({ vatAmount, amount, documentType, category, buyerNamed, vendorVatCode }: VatQuestion): { back: number; lost: number; reason: VatLoss } {
  if (vatAmount <= 0) return { back: 0, lost: 0, reason: 'None' };
  if (!vendorVatCode.startsWith('LT')) return { back: 0, lost: 0, reason: 'AnotherCountry' };
  const half = category === 'ClientEntertainment';
  const most = half ? Math.round((vatAmount * 100) / 2) / 100 : vatAmount;
  const fuelReceipt = canNameBuyer(documentType, category, amount);
  if (documentType === 'VatInvoice' || (fuelReceipt && buyerNamed)) return { back: most, lost: 0, reason: half ? 'ClientEntertainment' : 'None' };
  return { back: 0, lost: most, reason: fuelReceipt ? 'BuyerNotNamed' : 'NoInvoice' };
}

/** Should an invoice be asked for: a till receipt and an amount over the limit (compared in cents)? */
export function invoiceRecommended(documentType: DocumentType, category: ExpenseCategory, amount: number): boolean {
  return documentType === 'CashReceipt' && Math.round(amount * 100) > cashReceiptLimit(category) * 100;
}
