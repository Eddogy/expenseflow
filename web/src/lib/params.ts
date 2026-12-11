import { useParams } from 'react-router';

// Skaičių skaitymas iš adreso.

// Teigiamas sveikas skaičius be priekinių nulių.
const positiveInteger = /^[1-9][0-9]*$/;

/**
 * Skaitinis :id iš maršruto (/expenses/63 → 63); netinkamas → null.
 * Ne Number(id): jis priimtų „1e2“, „0x10“, „007“, ir keli adresai rodytų tą patį įrašą.
 */
export function useIdParam(): number | null {
  const { id } = useParams();
  return id === undefined ? null : parseId(id);
}

/** Tekstas → teigiamas sveikas skaičius arba null (ir <select> reikšmėms: '' → null). */
export function parseId(text: string): number | null {
  if (!positiveInteger.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}
