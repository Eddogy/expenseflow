// Išlaidos formos reikšmės: tuščia forma naujai išlaidai ir užpildyta taisymui.
import type { components } from '@/api/schema';
import type { ExpenseDetails } from '@/api/types';

/** Formos laukai – tekstai, nes taip juos laiko įvesties laukai; į skaičius verčiama tik siunčiant. */
export interface ExpenseFormValues {
  expenseDate: string;
  vendorId: string;
  projectId: string;
  category: string;
  amount: string;
  vatRate: string;
  documentType: string;
  receiptNumber: string;
  description: string;
  participants: string;
}

/** Serverio užklausos kūnas (tas pats naujai išlaidai ir taisymui). */
export type ExpenseRequest = components['schemas']['ExpenseRequest'];

/** Tuščia forma naujai išlaidai: data – šiandien, dažniausias dokumentas – kasos kvitas, PVM – 21 %. */
export function emptyExpenseForm(today: string): ExpenseFormValues {
  return {
    expenseDate: today,
    vendorId: '',
    projectId: '',
    category: '',
    amount: '',
    vatRate: '21',
    documentType: 'KasosKvitas',
    receiptNumber: '',
    description: '',
    participants: '',
  };
}

/** Taisymui – laukai užpildomi tuo, kas jau išsaugota (suma – su kableliu, kaip žmogus ją rašytų). */
export function expenseFormFromDetails(e: ExpenseDetails): ExpenseFormValues {
  return {
    expenseDate: e.expenseDate,
    vendorId: String(e.vendorId),
    projectId: String(e.projectId),
    category: e.category,
    amount: e.amount.toFixed(2).replace('.', ','),
    vatRate: String(e.vatRate),
    documentType: e.documentType,
    receiptNumber: e.receiptNumber,
    description: e.description,
    participants: e.participants ?? '',
  };
}

/** Pardavėjas iš formos sąrašo: kategorija leidžia kartu pasiūlyti ir išlaidos kategoriją. */
interface VendorChoice {
  id: number;
  name: string;
  category: string;
}

/** Atpažinimo pasiūlymas (žr. receiptParser.ts). */
interface Guess {
  amount: number | null;
  date: string | null;
  vendorId: number | null;
  receiptNumber: string | null;
}

/**
 * Ką iš čekio įrašyti į formą (FR-14). Pildomi tik tušti laukai; data – tik jei tebėra „šiandien“
 * ir atpažinta data tinka (ne ateityje, ne senesnė nei 90 d.).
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
    updates.amount = guess.amount.toFixed(2).replace('.', ',');
    filled.push('suma');
  }
  if (guess.date && guess.date !== current.expenseDate && current.expenseDate === today && isValidDate(guess.date)) {
    updates.expenseDate = guess.date;
    filled.push('data');
  }
  const vendor = vendors.find((v) => v.id === guess.vendorId);
  if (vendor && current.vendorId === '') {
    updates.vendorId = String(vendor.id);
    filled.push('pardavėjas');
    // Pardavėjo kategorija (pvz., degalinė → Degalai) – dažniausiai teisinga išlaidos kategorija.
    if (current.category === '') {
      updates.category = vendor.category;
      filled.push('kategorija');
    }
  }
  if (guess.receiptNumber && current.receiptNumber.trim() === '' && isValidNumber(guess.receiptNumber)) {
    updates.receiptNumber = guess.receiptNumber;
    filled.push('dokumento numeris');
  }
  return { updates, filled };
}
