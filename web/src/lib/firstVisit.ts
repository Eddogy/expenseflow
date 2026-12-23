import { useEffect, useState } from 'react';

// Is the page opened for the first time in this tab? Entry animations are shown only then.

// The mark is written in an effect and not while rendering: StrictMode renders twice, and the second time would "steal" the animation.
export function useFirstVisit(key: string): boolean {
  const storageKey = `ef-seen-${key}`;
  const [first] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === null;
    } catch {
      return false; // private mode without sessionStorage
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // without sessionStorage the animation simply plays again
    }
  }, [storageKey]);

  // Animations are switched off in the system, so do not show them
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return first && !reduced;
}
