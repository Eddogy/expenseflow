// What people see instead of the API's code names. Texts are looked up when shown, so they follow the language.
import type { DocumentType, ExpenseCategory, ExpenseStatus } from '@/api/types';
import { currentLanguage, t, type TextKey } from '@/i18n';

// "satisfies" makes the compiler ask for a text when the API gets a new value
const statuses = { Submitted: 'Submitted', Approved: 'Approved', Rejected: 'Rejected', Paid: 'Paid' } as const satisfies Record<ExpenseStatus, TextKey>;

const categories = {
  Fuel: 'Fuel',
  Meals: 'Meals',
  Transport: 'Transport',
  Accommodation: 'Accommodation',
  Equipment: 'Equipment and office supplies',
  Other: 'Other',
  ClientEntertainment: 'Client entertainment',
  Communications: 'Phone and internet',
  PerDiem: 'Per diem',
} as const satisfies Record<ExpenseCategory, TextKey>;

const documentTypeNames = {
  CashReceipt: 'Till receipt',
  VatInvoice: 'VAT invoice',
  Invoice: 'Invoice',
  Other: 'Other document',
  PerDiemCalculation: 'Per diem calculation',
} as const satisfies Record<DocumentType, TextKey>;

export const statusLabel = (value: ExpenseStatus): string => t(statuses[value]);
export const categoryLabel = (value: ExpenseCategory): string => t(categories[value]);
export const documentLabel = (value: DocumentType): string => t(documentTypeNames[value]);

// What can be chosen for a purchase: a per diem is worked out from a trip
export const categoryValues = (Object.keys(categories) as ExpenseCategory[]).filter((c) => c !== 'PerDiem');
export const documentTypeValues = (Object.keys(documentTypeNames) as DocumentType[]).filter((d) => d !== 'PerDiemCalculation');

/** Is a document still missing? A per diem has none: its proof is the calculation. */
export const lacksDocument = (e: { receiptCount: number; category: ExpenseCategory }) => e.receiptCount === 0 && e.category !== 'PerDiem';

// Written here, so the headings do not depend on which languages the phone has
const months = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  lt: ['sausis', 'vasaris', 'kovas', 'balandis', 'gegužė', 'birželis', 'liepa', 'rugpjūtis', 'rugsėjis', 'spalis', 'lapkritis', 'gruodis'],
};

// One or two letters, as in a printed calendar, from Monday
const weekdays = {
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  lt: ['Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št', 'Sk'],
};
export const weekdayNames = (): readonly string[] => weekdays[currentLanguage()];

/** Heading of a month in the list: "2026-11-23" → "November 2026", "2026 m. lapkritis". */
export function monthTitle(isoDate: string): string {
  const year = isoDate.slice(0, 4);
  const month = months[currentLanguage()][Number(isoDate.slice(5, 7)) - 1] ?? '';
  return currentLanguage() === 'lt' ? `${year} m. ${month}` : `${month} ${year}`;
}
