import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiUrl } from '../api/client.ts';
import { startDemo } from '../demo/index.ts';

// Lists and numbers only. An open expense stays as the person sees it: if it changed under their hand, they could approve
// another amount than the one they have read. The page says that it has changed, and they load it themselves (Decision.tsx).
const LISTS = ['dashboard', 'approvals', 'expenses', 'payments'];

const TRY_AGAIN_MS = 30_000;

/**
 * While the page is in front of the eyes, the server tells when something has changed and the lists load again.
 * The message carries no data, so it cannot show anybody more than they may see.
 */
export function useLiveChanges(): void {
  const client = useQueryClient();

  useEffect(() => {
    if (startDemo !== null) return; // one visitor and one page: there is nobody to hear from
    let source: EventSource | null = null;
    let timer: number | undefined;
    let wasAway = false; // something may have happened while nobody listened

    const refresh = () => LISTS.forEach((key) => void client.invalidateQueries({ queryKey: [key] }));

    const stop = () => {
      window.clearTimeout(timer);
      source?.close();
      source = null;
    };

    const listen = () => {
      stop();
      const current = new EventSource(apiUrl('/api/v1/changes'));
      source = current;
      current.addEventListener('changed', refresh);
      current.addEventListener('ready', () => {
        if (wasAway) refresh();
        wasAway = true; // the next "ready" comes after a break
      });
      // The browser connects again by itself after a short break, but gives up when the server answers with an error
      current.addEventListener('error', () => {
        if (current.readyState === EventSource.CLOSED) timer = window.setTimeout(listen, TRY_AGAIN_MS);
      });
    };

    // A browser keeps only six connections to one address, so tabs that nobody looks at give theirs back
    const onVisibility = () => (document.hidden ? stop() : listen());

    if (!document.hidden) listen();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [client]);
}
