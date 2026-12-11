import { useCallback, useSyncExternalStore } from 'react';

// Ar galioja CSS @media sąlyga; komponentas persipiešia, kai ji pasikeičia.
export function useMediaQuery(query: string): boolean {
  // Stabili funkcija, kad React nepersiregistruotų kiekvieną piešimą
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}
