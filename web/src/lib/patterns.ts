// Įvesties šablonai (regex), tokie pat kaip serveryje; galutinai tikrina serveris.

// Skaitmenys rašomi [0-9], ne \d: .NET \d priima ir kitų raštų skaitmenis, naršyklė – ne.

/** Lietuviškas telefonas tarptautiniu formatu: +370 ir 8 skaitmenys. Pvz., +37061234567. */
export const PHONE = /^\+370[0-9]{8}$/;

/** Lietuviškas IBAN be tarpų: „LT“ ir 18 skaitmenų. Pvz., LT121000011101001000. */
export const IBAN = /^LT[0-9]{18}$/;

/**
 * IBAN kontroliniai skaitmenys (ISO 13616, mod 97), kaip serveryje.
 * Liekana skaičiuojama po vieną skaitmenį, nes 24 skaitmenų skaičius netelpa į number.
 */
export function hasValidIbanChecksum(iban: string): boolean {
  const text = iban.replaceAll(' ', '').toUpperCase();
  if (!IBAN.test(text)) return false;
  const digits = [...(text.slice(4) + text.slice(0, 4))].map((c) => (c >= 'A' && c <= 'Z' ? String(c.charCodeAt(0) - 55) : c)).join('');
  let remainder = 0;
  for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}

/** PVM mokėtojo kodas: „LT“ ir 9 skaitmenys (juridinis asmuo) arba 12 (fizinis). */
export const VAT_CODE = /^LT[0-9]{9}([0-9]{3})?$/;

/** Įmonės kodas: lygiai 9 skaitmenys. */
export const COMPANY_CODE = /^[0-9]{9}$/;

/** Užsienio (ES) PVM kodas: šalies raidės ir 2–12 raidžių ar skaitmenų, pvz., EE102345619, IE9876543W. */
export const EU_VAT_CODE = /^[A-Z]{2}[0-9A-Z]{2,12}$/;

/** Užsienio įmonės (registro) kodas: šalys jį rašo skirtingai, todėl tik raidės, skaitmenys ir „-“, 2–20 ženklų. */
export const FOREIGN_COMPANY_CODE = /^[0-9A-Z-]{2,20}$/;

/** Ar pardavėjas lietuviškas – pagal PVM kodo pradžią. */
export const isLithuanianVat = (vatCode: string): boolean => vatCode.trim().toUpperCase().startsWith('LT');

/** Projekto kodas: PRJ-metai-numeris. Pvz., PRJ-2026-001. */
export const PROJECT_CODE = /^PRJ-[0-9]{4}-[0-9]{3}$/;

/** Čekio Nr.: didžiosios raidės, skaitmenys, „/“ ir „-“, 3–30 ženklų. Brūkšnelis klasės gale, kad nebūtų laikomas intervalu. */
export const RECEIPT_NUMBER = /^[A-Z0-9/-]{3,30}$/;

/** Banko mokėjimo Nr. – kaip čekio, tik iki 50 ženklų. */
export const PAYMENT_REFERENCE = /^[A-Z0-9/-]{3,50}$/;

/** Suma su kableliu ARBA tašku ir ne daugiau kaip 2 skaitmenimis po jo: 12,40 arba 12.4. */
export const AMOUNT = /^[0-9]{1,7}([.,][0-9]{1,2})?$/;

/** Slaptažodis (NF16): bent 8 ženklai, mažoji ir didžioji raidė, skaitmuo ir specialusis simbolis; kaip serveryje. */
export const PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}$/;

/** El. paštas: kažkas, „@“, kažkas, taškas, kažkas (be tarpų). Paprastas patikrinimas – tikrą adresą patvirtina tik laiškas. */
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** R20: registruotis galima tik darbo el. paštu. Turi sutapti su serverio nustatymu. */
export const WORK_EMAIL_DOMAIN = 'expenseflow.lt';
// Domeno taškas ekranuojamas, kitaip regex jis reikštų bet kokį ženklą.
export const WORK_EMAIL = new RegExp(`^[^@\\s]+@${WORK_EMAIL_DOMAIN.replaceAll('.', '\\.')}$`, 'i');
