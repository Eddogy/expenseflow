// The values of the expense form and how they become a request.
import type { ExpenseDetails, ExpenseRequest } from '@/api/types';
import { t } from '@/i18n';

import { amountToInput, parseAmount } from './format';
import { categoryValues, documentTypeValues } from './labels';
import { canNameBuyer, vatFromGross } from './vat';

/** The fields are texts, because that is what a person types; they become numbers only when sent. */
export interface ExpenseFormValues {
  expenseDate: string;
  vendorId: string;
  projectId: string;
  category: string;
  amount: string;
  vatRate: string;
  /** Empty – VAT is calculated from the rate; filled in only when the document says otherwise. */
  vatAmount: string;
  documentType: string;
  /** The company is printed on a fuel receipt. */
  buyerNamed: boolean;
  /** Paid with the bank card of the company: nothing is paid back. */
  companyCard: boolean;
  receiptNumber: string;
  description: string;
  participants: string;
}

/** An empty form: today, a till receipt and 21% VAT, because these are the most common. */
export function emptyExpenseForm(today: string): ExpenseFormValues {
  return {
    expenseDate: today,
    vendorId: '',
    projectId: '',
    category: '',
    amount: '',
    vatRate: '21',
    vatAmount: '',
    documentType: 'CashReceipt',
    buyerNamed: false,
    companyCard: false,
    receiptNumber: '',
    description: '',
    participants: '',
  };
}

/** What fills the form: an expense from the server, or one that still waits on the phone. */
type FormSource = Pick<ExpenseDetails, 'expenseDate' | 'vendorId' | 'projectId' | 'category' | 'amount' | 'vatRate' | 'documentType' | 'buyerNamed' | 'companyCard' | 'receiptNumber' | 'description' | 'participants'> & {
  vatAmount: number | null;
};

const cents = (value: number) => Math.round(value * 100);

export function expenseFormFrom(e: FormSource): ExpenseFormValues {
  // Only a VAT typed by hand is shown; a calculated one stays empty, so it follows a new amount or rate
  const typedVat = e.vatAmount !== null && cents(e.vatAmount) !== cents(vatFromGross(e.amount, e.vatRate));
  return {
    expenseDate: e.expenseDate,
    vendorId: String(e.vendorId),
    projectId: String(e.projectId),
    category: e.category,
    amount: amountToInput(e.amount),
    vatRate: String(e.vatRate),
    vatAmount: typedVat ? amountToInput(e.vatAmount ?? 0) : '',
    documentType: e.documentType,
    buyerNamed: e.buyerNamed,
    companyCard: e.companyCard,
    receiptNumber: e.receiptNumber,
    description: e.description,
    participants: e.participants ?? '',
  };
}

/** Called after the checks have passed; null only if the form has a value that the API does not know. */
export function toExpenseRequest(v: ExpenseFormValues): ExpenseRequest | null {
  const category = categoryValues.find((c) => c === v.category);
  const documentType = documentTypeValues.find((d) => d === v.documentType);
  if (!category || !documentType) return null;
  const amount = parseAmount(v.amount) ?? 0;
  return {
    vendorId: Number(v.vendorId),
    projectId: Number(v.projectId),
    expenseDate: v.expenseDate,
    amount,
    vatRate: Number(v.vatRate),
    vatAmount: v.vatAmount.trim() === '' ? null : parseAmount(v.vatAmount), // null – the server calculates it from the rate
    category,
    documentType,
    // The box is shown only for a fuel receipt; a mark left from before is not sent
    buyerNamed: v.buyerNamed && canNameBuyer(documentType, category, amount),
    companyCard: v.companyCard,
    description: v.description.trim(),
    participants: category === 'ClientEntertainment' ? v.participants.trim() : null,
    receiptNumber: v.receiptNumber.trim().toUpperCase(),
  };
}

/** A vendor from the list of the form: its category lets us suggest the expense category too. */
interface VendorChoice {
  id: number;
  name: string;
  category: string;
}

/** A suggestion of the recognition (see receiptParser.ts). */
interface Guess {
  amount: number | null;
  date: string | null;
  vendorId: number | null;
  receiptNumber: string | null;
  namesCompany: boolean;
}

/**
 * What to copy from the receipt into the form. Only empty fields are filled; the date only if it is still "today"
 * and the recognised one is allowed (not in the future, not older than 90 days).
 */
export function valuesFromReceipt(
  current: ExpenseFormValues,
  guess: Guess,
  vendors: readonly VendorChoice[],
  today: string,
  isValidDate: (date: string) => boolean,
  isValidNumber: (number: string) => boolean,
): { updates: Partial<ExpenseFormValues>; filled: string[] } {
  const updates: Partial<ExpenseFormValues> = {};
  const filled: string[] = [];
  if (guess.amount !== null && guess.amount > 0 && current.amount.trim() === '') {
    updates.amount = amountToInput(guess.amount);
    filled.push(t('amount'));
  }
  if (guess.date && guess.date !== current.expenseDate && current.expenseDate === today && isValidDate(guess.date)) {
    updates.expenseDate = guess.date;
    filled.push(t('date'));
  }
  const vendor = vendors.find((v) => v.id === guess.vendorId);
  if (vendor && current.vendorId === '') {
    updates.vendorId = String(vendor.id);
    filled.push(t('vendor'));
    // What this person usually buys there (e.g. at a petrol station → Fuel); "Other" would say nothing
    if (current.category === '' && vendor.category !== 'Other') {
      updates.category = vendor.category;
      filled.push(t('category'));
    }
  }
  if (guess.receiptNumber && current.receiptNumber.trim() === '' && isValidNumber(guess.receiptNumber)) {
    updates.receiptNumber = guess.receiptNumber;
    filled.push(t('document number'));
  }
  // Said only where the form asks about it: on a fuel receipt
  const category = categoryValues.find((c) => c === (updates.category ?? current.category));
  const type = documentTypeValues.find((d) => d === current.documentType);
  if (guess.namesCompany && !current.buyerNamed && category && type && canNameBuyer(type, category, guess.amount)) {
    updates.buyerNamed = true;
    filled.push(t('buyer'));
  }
  return { updates, filled };
}
