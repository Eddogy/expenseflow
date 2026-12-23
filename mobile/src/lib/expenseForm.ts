// The values of the expense form: an empty form for a new expense and a filled one for correcting.
import type { components } from '@/api/schema';
import type { ExpenseDetails } from '@/api/types';
import { t } from '@/i18n';
import { amountToInput } from '@/lib/format';

/** The form fields are texts, because that is what inputs hold; they become numbers only when sent. */
export interface ExpenseFormValues {
  expenseDate: string;
  vendorId: string;
  projectId: string;
  category: string;
  amount: string;
  vatRate: string;
  documentType: string;
  /** The company is printed on a fuel receipt: 'yes' or empty. */
  buyerNamed: string;
  receiptNumber: string;
  description: string;
  participants: string;
}

/** The request body (the same for creating and correcting). */
export type ExpenseRequest = components['schemas']['ExpenseRequest'];

/** An empty form for a new expense: today's date, the most common document (a till receipt) and 21% VAT. */
export function emptyExpenseForm(today: string): ExpenseFormValues {
  return {
    expenseDate: today,
    vendorId: '',
    projectId: '',
    category: '',
    amount: '',
    vatRate: '21',
    documentType: 'CashReceipt',
    buyerNamed: '',
    receiptNumber: '',
    description: '',
    participants: '',
  };
}

/** For correcting: the fields are filled with what is saved (the amount as the person would type it). */
export function expenseFormFromDetails(e: ExpenseDetails): ExpenseFormValues {
  return {
    expenseDate: e.expenseDate,
    vendorId: String(e.vendorId),
    projectId: String(e.projectId),
    category: e.category,
    amount: amountToInput(e.amount),
    vatRate: String(e.vatRate),
    documentType: e.documentType,
    buyerNamed: e.buyerNamed ? 'yes' : '',
    receiptNumber: e.receiptNumber,
    description: e.description,
    participants: e.participants ?? '',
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
    // The category of the vendor (e.g. a petrol station → Fuel) is usually the right one for the expense.
    if (current.category === '') {
      updates.category = vendor.category;
      filled.push(t('category'));
    }
  }
  if (guess.receiptNumber && current.receiptNumber.trim() === '' && isValidNumber(guess.receiptNumber)) {
    updates.receiptNumber = guess.receiptNumber;
    filled.push(t('document number'));
  }
  return { updates, filled };
}
