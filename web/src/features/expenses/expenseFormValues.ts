import { t } from '../../i18n/index.ts';
import { amountToInput, parseAmount } from '../../lib/format.ts';
import { canNameBuyer, vatFromGross } from '../../lib/vat.ts';
import type { DocumentType, ExpenseCategory } from '../../api/types.ts';

/** The fields of an expense that fill the form for correcting (an answer of the server fits too). */
export interface ExpenseFormSource {
  expenseDate: string;
  vendorId: number | null;
  projectId: number;
  category: ExpenseCategory;
  amount: number;
  vatRate: number;
  vatAmount: number;
  documentType: DocumentType;
  buyerNamed: boolean;
  companyCard: boolean;
  description: string;
  participants: string | null;
  receiptNumber: string;
}

// The values of the form (texts, e.g. "12,40") and how they become a request with numbers, only when sending.

export interface ExpenseFormValues {
  expenseDate: string;
  vendorId: string;
  projectId: string;
  category: ExpenseCategory | '';
  amount: string;
  vatRate: string;
  /** Empty – VAT is calculated from the rate; filled in only when the document says otherwise. */
  vatAmount: string;
  documentType: DocumentType;
  /** The company is printed on a fuel receipt. */
  buyerNamed: boolean;
  /** Paid with the bank card of the company: nothing is paid back. */
  companyCard: boolean;
  description: string;
  participants: string;
  receiptNumber: string;
}

/** What the form sends: the same fields, but numbers are numbers and VAT is already calculated. */
export interface ExpenseRequest {
  expenseDate: string;
  vendorId: number;
  projectId: number;
  category: ExpenseCategory;
  amount: number;
  vatRate: number;
  vatAmount: number;
  documentType: DocumentType;
  buyerNamed: boolean;
  companyCard: boolean;
  description: string;
  participants: string | null;
  receiptNumber: string;
}

export function emptyExpenseForm(today: string): ExpenseFormValues {
  return {
    expenseDate: today, // an expense is usually submitted on the same day
    vendorId: '',
    projectId: '',
    category: '',
    amount: '',
    vatRate: '21',
    vatAmount: '',
    documentType: 'CashReceipt',
    buyerNamed: false,
    companyCard: false,
    description: '',
    participants: '',
    receiptNumber: '',
  };
}

/** Was the VAT typed by hand: does it differ from the one calculated from the rate (compared in cents)? */
function isManualVat(e: ExpenseFormSource): boolean {
  return Math.round(e.vatAmount * 100) !== Math.round(vatFromGross(e.amount, e.vatRate) * 100);
}

/** When correcting: the values of the expense → form fields (numbers → text). */
export function expenseFormFromDetails(e: ExpenseFormSource): ExpenseFormValues {
  return {
    expenseDate: e.expenseDate,
    vendorId: String(e.vendorId),
    projectId: String(e.projectId),
    category: e.category,
    amount: amountToInput(e.amount),
    vatRate: String(e.vatRate),
    // A calculated VAT stays empty, so it follows a new amount or rate
    vatAmount: isManualVat(e) ? amountToInput(e.vatAmount) : '',
    documentType: e.documentType,
    buyerNamed: e.buyerNamed,
    companyCard: e.companyCard,
    description: e.description,
    participants: e.participants ?? '',
    receiptNumber: e.receiptNumber,
  };
}

/** The values of the form → a request. Called only after the checks have passed, so the fields have the right format. */
export function toExpenseRequest(v: ExpenseFormValues): ExpenseRequest {
  if (v.category === '') throw new Error(t('The form is not complete.'));
  const amount = parseAmount(v.amount) ?? 0;
  const vatRate = Number(v.vatRate);
  return {
    expenseDate: v.expenseDate,
    vendorId: Number(v.vendorId),
    projectId: Number(v.projectId),
    category: v.category,
    amount,
    vatRate,
    // Empty VAT is calculated from the rate
    vatAmount: v.vatAmount.trim() === '' ? vatFromGross(amount, vatRate) : (parseAmount(v.vatAmount) ?? 0),
    documentType: v.documentType,
    // The box is on the screen only for a fuel receipt; a mark left from before is not sent
    buyerNamed: v.buyerNamed && canNameBuyer(v.documentType, v.category, amount),
    companyCard: v.companyCard,
    description: v.description.trim(),
    // Participants are saved only for client entertainment
    participants: v.category === 'ClientEntertainment' ? v.participants.trim() : null,
    receiptNumber: v.receiptNumber.trim().toUpperCase(),
  };
}
