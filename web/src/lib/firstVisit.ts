import { useEffect, useState } from 'react';

// Ar puslapis atidarytas pirmą kartą šiame skirtuke – įėjimo animacijos rodomos tik tada.

// Žymė įrašoma efekte, o ne piešiant: StrictMode piešia du kartus ir antras piešimas „pavogtų“ animaciją.
export function useFirstVisit(key: string): boolean {
  const storageKey = `ef-seen-${key}`;
  const [first] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === null;
    } catch {
      return false; // privatus režimas be sessionStorage
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // be sessionStorage animacija tiesiog kartosis
    }
  }, [storageKey]);

  // Sistemoje išjungtos animacijos – nerodome
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return first && !reduced;
}
