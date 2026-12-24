import { useParams } from 'react-router';

// Reading numbers from the address.

// A positive whole number without leading zeros.
const positiveInteger = /^[1-9][0-9]*$/;

/**
 * The numeric :id of a route (/expenses/63 → 63); invalid → null.
 * Not Number(id): it accepts "1e2", "0x10" and "007", and several addresses would show the same item.
 */
export function useIdParam(): number | null {
  const { id } = useParams();
  return id === undefined ? null : parseId(id);
}

/** Text → a positive whole number or null (also for <select> values: '' → null). */
export function parseId(text: string): number | null {
  if (!positiveInteger.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}
