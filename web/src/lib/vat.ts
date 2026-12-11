import type { DocumentType, ExpenseCategory } from '../api/types.ts';

// PVM skaičiavimas (R13) ir kasos kvito riba (R14); galutinę sumą skaičiuoja serveris (VatCalculator).

/** Leidžiami PVM tarifai Lietuvoje (%): bendras 21, apgyvendinimas 12, kai kurios prekės 5, neapmokestinama 0. */
export const VAT_RATES = [21, 12, 5, 0] as const;

/** R13: numatytasis tarifas pagal kategoriją – apgyvendinimui 12 %, kitoms 21 % (žmogus gali pakeisti). */
export function defaultVatRate(category: ExpenseCategory): number {
  return category === 'Apgyvendinimas' ? 12 : 21;
}

/**
 * PVM iš sumos su PVM: suma × tarifas / (100 + tarifas), apvalinama nuo nulio (NF12). Pvz., 12,10 € ir 21 % → 2,10 €.
 * Skaičiuojama sveikais centais: su trupmenomis 0,045 virstų 0,04499… ir suapvalėtų į 0,04.
 */
export function vatFromGross(gross: number, rate: number): number {
  if (rate <= 0 || gross <= 0) return 0;
  const numerator = Math.round(gross * 100) * rate; // centai × tarifas – sveikas skaičius
  const denominator = 100 + rate;
  const whole = Math.floor(numerator / denominator);
  const remainder = numerator - whole * denominator;
  // Liekana ≥ pusei daliklio → apvaliname į viršų (tai ir yra „nuo nulio“ teigiamiems skaičiams)
  return (remainder * 2 >= denominator ? whole + 1 : whole) / 100;
}

/** R13: didžiausias galimas PVM – pagal didžiausią tarifą (21 %); ranka įvestas PVM negali būti didesnis. */
export function maxVat(gross: number): number {
  return vatFromGross(gross, 21);
}

/** R14: kasos kvitas pagrindžia išlaidą tik iki šios sumos su PVM (degalams – 150 €, kitoms – 100 €). */
export function cashReceiptLimit(category: ExpenseCategory): number {
  return category === 'Degalai' ? 150 : 100;
}

/** R14: ar reikėtų prašyti sąskaitos faktūros – kasos kvitas ir suma virš ribos (lyginama centais). */
export function invoiceRecommended(documentType: DocumentType, category: ExpenseCategory, amount: number): boolean {
  return documentType === 'KasosKvitas' && Math.round(amount * 100) > cashReceiptLimit(category) * 100;
}
