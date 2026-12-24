// What people see instead of the API's code names. Texts are looked up when shown, so they follow the language.
import type { ApprovalDecision, DocumentType, ExpenseCategory, ExpenseStatus, RecognitionStatus, Role, VatLoss } from '../api/types.ts';
import { currentLanguage, currentLocale, t, type TextKey } from '../i18n/index.ts';

// "satisfies" makes the compiler ask for a text when the API gets a new value
const statuses = { Submitted: 'Submitted', Approved: 'Approved', Rejected: 'Rejected', Paid: 'Paid' } as const satisfies Record<ExpenseStatus, TextKey>;
const decisions = { Approved: 'Approved', Rejected: 'Rejected' } as const satisfies Record<ApprovalDecision, TextKey>;
const roles = { Employee: 'Employee', Manager: 'Manager', Accountant: 'Accountant', Administrator: 'Administrator' } as const satisfies Record<Role, TextKey>;

const categories = {
  Fuel: 'Fuel',
  Meals: 'Meals',
  Transport: 'Transport',
  Accommodation: 'Accommodation',
  Equipment: 'Equipment and office supplies',
  Other: 'Other',
  ClientEntertainment: 'Client entertainment',
  Communications: 'Phone and internet', // a separate cost line, so not "Other"
  PerDiem: 'Per diem',
} as const satisfies Record<ExpenseCategory, TextKey>;

const documentTypes = {
  CashReceipt: 'Till receipt',
  VatInvoice: 'VAT invoice',
  Invoice: 'Invoice',
  Other: 'Other document',
  PerDiemCalculation: 'Per diem calculation',
} as const satisfies Record<DocumentType, TextKey>;

const recognition = {
  NotProcessed: 'Not read',
  Recognized: 'Read by the phone',
  Failed: 'Could not be read',
} as const satisfies Record<RecognitionStatus, TextKey>;

const vatLosses = {
  None: '–',
  NoInvoice: 'No VAT invoice',
  BuyerNotNamed: 'The receipt does not name the company',
  ClientEntertainment: 'Client entertainment',
  AnotherCountry: 'Another country',
} as const satisfies Record<VatLoss, TextKey>;

export const statusLabel = (value: ExpenseStatus): string => t(statuses[value]);
export const decisionLabel = (value: ApprovalDecision): string => t(decisions[value]);
export const categoryLabel = (value: ExpenseCategory): string => t(categories[value]);
export const documentTypeLabel = (value: DocumentType): string => t(documentTypes[value]);
export const vatLossLabel = (value: VatLoss): string => t(vatLosses[value]);
export const recognitionLabel = (value: RecognitionStatus): string => t(recognition[value]);

/** The server may know a role this version does not; then its own name is shown. */
export const roleLabel = (value: string): string => (has(roles, value) ? t(roles[value as Role]) : value);

/** Not "value in object": that would also accept inherited names such as 'toString'. */
const has = (object: object, value: string) => Object.prototype.hasOwnProperty.call(object, value);

export function isStatus(value: string): value is ExpenseStatus {
  return has(statuses, value);
}

export function isCategory(value: string): value is ExpenseCategory {
  return has(categories, value);
}

// What can be chosen for a purchase: a per diem has its own form
export const categoryValues = (Object.keys(categories) as ExpenseCategory[]).filter((c) => c !== 'PerDiem');
export const documentTypeValues = (Object.keys(documentTypes) as DocumentType[]).filter((d) => d !== 'PerDiemCalculation');

const monthOf = (index: number) => new Date(Date.UTC(2026, index, 1));

/** Month name on its own, 0 is January: "January", "Sausis". */
export function monthName(index: number): string {
  const name = new Intl.DateTimeFormat(currentLocale(), { month: 'long', timeZone: 'UTC' }).format(monthOf(index));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Browsers shorten Lithuanian months to numbers, and three letters would make two months look the same (Rug, Rug)
const shortLt = ['Sau', 'Vas', 'Kov', 'Bal', 'Geg', 'Bir', 'Lie', 'Rgp', 'Rgs', 'Spa', 'Lap', 'Gru'];

export function monthShort(index: number): string {
  if (currentLanguage() === 'lt') return shortLt[index] ?? '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(monthOf(index));
}

export const monthIndexes = Array.from({ length: 12 }, (_, i) => i);
