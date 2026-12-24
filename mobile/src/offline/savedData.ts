// What was loaded the last time stays on the phone, so the app opens at once and shows something without a connection too.
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';

interface Saved {
  key: QueryKey;
  data: unknown;
  at: number;
}

const VERSION = 1; // raised when the shape of the data changes: old data would break the screens
const SAVE_AFTER_MS = 1_000;
const DETAILS = 30; // the expenses opened last

const file = () => new File(Paths.document, `saved-v${VERSION}.json`);

/** The amounts, the first page of my expenses, the lists of the forms and the expenses that were opened. */
function isKept(key: QueryKey): boolean {
  const [first, second, search, status] = key;
  return first === 'dashboard' || first === 'lookups' || (first === 'expenses' && (second === 'details' || (second === 'mine' && search === '' && status === 'all')));
}

/** Of a long list only the first page is kept: the others are loaded again while scrolling. */
function firstPage(data: unknown): unknown {
  if (typeof data !== 'object' || data === null || !('pages' in data) || !('pageParams' in data)) return data;
  const { pages, pageParams } = data as { pages: unknown[]; pageParams: unknown[] };
  return { pages: pages.slice(0, 1), pageParams: pageParams.slice(0, 1) };
}

/** Puts the saved data into the memory of the app. Returns false when there is none, e.g. after signing out. */
export function restoreSaved(client: QueryClient): boolean {
  try {
    if (!file().exists) return false;
    const saved = JSON.parse(file().textSync()) as Saved[];
    // `updatedAt` is the old time, so everything is refreshed as soon as it is shown
    for (const { key, data, at } of saved) client.setQueryData(key, data, { updatedAt: at });
    return saved.length > 0;
  } catch {
    forgetSaved();
    return false;
  }
}

/** Saves after every change, but not more often than once a second. Returns how to stop. */
export function keepSaved(client: QueryClient): () => void {
  // Otherwise what nobody has looked at for five minutes would leave the memory and, with it, the file
  for (const key of ['dashboard', 'lookups', 'expenses']) client.setQueryDefaults([key], { gcTime: Infinity });

  let timer: ReturnType<typeof setTimeout> | null = null;
  const stopListening = client.getQueryCache().subscribe(({ type, query }) => {
    if (type !== 'updated' || query.state.status !== 'success' || !isKept(query.queryKey)) return;
    timer ??= setTimeout(() => {
      timer = null;
      write(client);
    }, SAVE_AFTER_MS);
  });
  return () => {
    stopListening();
    if (timer) clearTimeout(timer);
  };
}

function write(client: QueryClient) {
  const all = client
    .getQueryCache()
    .getAll()
    .filter((q) => q.state.data !== undefined && isKept(q.queryKey))
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  if (all.length === 0) return; // the person has just signed out
  const details = all.filter((q) => q.queryKey[1] === 'details').slice(0, DETAILS);
  const saved: Saved[] = [...all.filter((q) => q.queryKey[1] !== 'details'), ...details].map((q) => ({ key: q.queryKey, data: firstPage(q.state.data), at: q.state.dataUpdatedAt }));
  try {
    file().writeSync(JSON.stringify(saved));
  } catch {
    // The phone is full: the app works, only without old data the next time
  }
}

export function forgetSaved(): void {
  try {
    if (file().exists) file().delete();
  } catch {
    // It will be written over
  }
}
