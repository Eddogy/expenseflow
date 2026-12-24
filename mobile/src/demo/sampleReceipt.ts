import { File, Paths } from 'expo-file-system';

import { REQUEST_MS, timeLimit } from '@/api/timeLimit';

import { DEMONSTRATION } from './server';

/** The pictures lie next to the page with the server and are made anew every week, so their dates never get too old. */
const NAMES = ['fuel', 'meal'] as const;
let taken = 0;

/** Brings one of the sample receipts to the phone and returns its place there. The next time it is another one. */
export async function sampleReceipt(): Promise<string> {
  const name = NAMES[taken % NAMES.length];
  const limit = timeLimit(REQUEST_MS);
  try {
    const response = await fetch(`${DEMONSTRATION}/samples/${name}.jpg`, { signal: limit.signal });
    if (!response.ok) throw new Error(`The sample receipt answered ${response.status}`);
    const file = new File(Paths.cache, `sample-${name}.jpg`);
    await file.write(await response.arrayBuffer());
    taken++;
    return file.uri;
  } finally {
    limit.clear();
  }
}
