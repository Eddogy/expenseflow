import { amountToInput, parseAmount } from '../../lib/format.ts';
import { vatFromGross } from '../../lib/vat.ts';
import type { DocumentType, ExpenseCategory } from '../../api/types.ts';

/** Išlaidos laukai, iš kurių užpildoma taisymo forma (tinka ir serverio atsakymui). */
export interface ExpenseFormSource {
  expenseDate: string;
  vendorId: number;
  projectId: number;
  category: ExpenseCategory;
  amount: number;
  vatRate: number;
  vatAmount: number;
  documentType: DocumentType;
  description: string;
  participants: string | null;
  receiptNumber: string;
}

// ============================================================================
// expenseFormValues.ts – išlaidos formos reikšmės ir jų vertimas į „užklausą“ (tą, kurią vėliau siųsime POST/PUT
// /api/v1/expenses). Formos laukuose VISKAS – tekstas (taip veikia HTML <input>: „12,40“), o užklausoje – skaičiai.
// Verčiama tik siunčiant, kai laukai jau patikrinti. Tą pačią formą naudoja „Nauja išlaida“ ir „Išlaidos taisymas“.
// ============================================================================

export interface ExpenseFormValues {
  expenseDate: string;
  vendorId: string;
  projectId: string;
  category: ExpenseCategory | '';
  amount: string;
  vatRate: string;
  /** Tuščia – PVM apskaičiuojamas pagal tarifą (R13); užpildoma tik tada, kai dokumente PVM kitoks. */
  vatAmount: string;
  documentType: DocumentType;
  description: string;
  participants: string;
  receiptNumber: string;
}

/** Ką forma „išsiunčia“: tie patys laukai, bet skaičiai – skaičiai, o PVM jau apskaičiuotas. */
export interface ExpenseRequest {
  expenseDate: string;
  vendorId: number;
  projectId: number;
  category: ExpenseCategory;
  amount: number;
  vatRate: number;
  vatAmount: number;
  documentType: DocumentType;
  description: string;
  participants: string | null;
  receiptNumber: string;
}

export function emptyExpenseForm(today: string): ExpenseFormValues {
  return {
    expenseDate: today, // dažniausiai išlaida pateikiama tą pačią dieną
    vendorId: '',
    projectId: '',
    category: '',
    amount: '',
    vatRate: '21',
    vatAmount: '',
    documentType: 'KasosKvitas',
    description: '',
    participants: '',
    receiptNumber: '',
  };
}

/** Ar PVM įvestas ranka: skiriasi nuo apskaičiuoto pagal tarifą (lyginama centais). */
function isManualVat(e: ExpenseFormSource): boolean {
  return Math.round(e.vatAmount * 100) !== Math.round(vatFromGross(e.amount, e.vatRate) * 100);
}

/** Taisant: esamos išlaidos reikšmės → formos laukai (skaičiai → tekstas su kableliu). */
export function expenseFormFromDetails(e: ExpenseFormSource): ExpenseFormValues {
  return {
    expenseDate: e.expenseDate,
    vendorId: String(e.vendorId),
    projectId: String(e.projectId),
    category: e.category,
    amount: amountToInput(e.amount),
    vatRate: String(e.vatRate),
    // Apskaičiuotas PVM paliekamas tuščias – pakeitus sumą ar tarifą jis persiskaičiuos; rodomas tik ranka įvestas
    vatAmount: isManualVat(e) ? amountToInput(e.vatAmount) : '',
    documentType: e.documentType,
    description: e.description,
    participants: e.participants ?? '',
    receiptNumber: e.receiptNumber,
  };
}

/** Formos reikšmės → užklausa. Kviečiama tik po sėkmingos patikros, todėl laukai jau teisingo formato. */
export function toExpenseRequest(v: ExpenseFormValues): ExpenseRequest {
  if (v.category === '') throw new Error('Forma neužpildyta.');
  const amount = parseAmount(v.amount) ?? 0;
  const vatRate = Number(v.vatRate);
  return {
    expenseDate: v.expenseDate,
    vendorId: Number(v.vendorId),
    projectId: Number(v.projectId),
    category: v.category,
    amount,
    vatRate,
    // R13: tuščias PVM – apskaičiuojamas pagal tarifą (serveryje tai darys VatCalculator)
    vatAmount: v.vatAmount.trim() === '' ? vatFromGross(amount, vatRate) : (parseAmount(v.vatAmount) ?? 0),
    documentType: v.documentType,
    description: v.description.trim(),
    // R15: dalyviai saugomi tik reprezentacijai – pakeitus kategoriją, senas tekstas neliks „pasislėpęs“
    participants: v.category === 'Reprezentacija' ? v.participants.trim() : null,
    receiptNumber: v.receiptNumber.trim().toUpperCase(),
  };
}
