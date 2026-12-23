import { useCallback, useSyncExternalStore } from 'react';

// Does a CSS @media condition hold? The component is drawn again when that changes.
export function useMediaQuery(query: string): boolean {
  // A stable function, so that React does not subscribe again on every render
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
