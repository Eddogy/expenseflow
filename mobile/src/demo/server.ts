// The app without a company: the same C# server runs inside the phone, in a page nobody sees (DemoServer.tsx).
// Here its answers find their way back to whoever asked. Nothing is kept: when the app is closed, everything begins again.
import type { File } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

import type { Answer, News, Question } from './messages';

/** Where the page is. It stands in the place of a company's address, so the rest of the app sees no difference. */
// Another address is only for trying a version that is not published yet
export const DEMONSTRATION = process.env.EXPO_PUBLIC_DEMONSTRATION || 'https://eddogy.github.io/expenseflow';

export const isDemonstration = (address: string) => address.startsWith(DEMONSTRATION);

const STARTING: News = { kind: 'downloading', done: 0 };
let news: News = STARTING;
const listeners = new Set<() => void>();

function change(next: News): void {
  news = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useDemoServer = (): News => useSyncExternalStore(subscribe, () => news);

let attempt = 0;
/** Grows with every "Try again", and the page is then opened anew. */
export const useAttempt = (): number => useSyncExternalStore(subscribe, () => attempt);

export function restart(): void {
  attempt++;
  change(STARTING);
}

type Waiting = { resolve: (response: Response) => void; reject: (reason: Error) => void };

let run: ((script: string) => void) | null = null;
const waiting = new Map<number, Waiting>();
let count = 0;

/** The page is open: `script` runs something in it. Returns what to do when it closes. */
export function connect(script: (text: string) => void): () => void {
  run = script;
  change(STARTING);
  return () => {
    run = null;
    stopped();
    change(STARTING);
  };
}

/** The page is gone or could not start. Whoever waits hears it at once, and not after the time limit. */
export function stopped(): void {
  waiting.forEach(({ reject }) => reject(new Error('The server in the phone has stopped.')));
  waiting.clear();
  change({ kind: 'failed' });
}

/** The page said something. */
export function hear(text: string): void {
  const message = JSON.parse(text) as News | Answer;
  if (message.kind === 'failed') return stopped();
  if (message.kind !== 'answer') {
    // The list of files grows while they arrive, so the share could go down; people would not understand that
    const back = message.kind === 'downloading' && news.kind === 'downloading' && message.done < news.done;
    return back ? undefined : change(message);
  }
  const asked = waiting.get(message.id);
  waiting.delete(message.id);
  const body = 'text' in message ? message.text : Uint8Array.from(atob(message.base64), (char) => char.charCodeAt(0));
  asked?.resolve(new Response(body.length > 0 ? body : null, { status: message.status, headers: message.headers }));
}

/** In place of `fetch`. */
export async function askDemonstration(input: Request | string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  (typeof input === 'string' ? new Headers(init.headers) : input.headers).forEach((value, name) => (headers[name] = value));
  const question: Question = {
    id: ++count,
    method: (typeof input === 'string' ? init.method : input.method) ?? 'GET',
    url: typeof input === 'string' ? input : input.url,
    headers,
  };
  if (init.body instanceof FormData) question.form = await fieldsOf(init.body);
  else if (typeof input !== 'string') question.text = (await input.text()) || undefined; // a GET must not have even an empty body

  return new Promise((resolve, reject) => {
    if (!run || init.signal?.aborted) return reject(new Error('The server in the phone does not run.'));
    waiting.set(question.id, { resolve, reject });
    init.signal?.addEventListener('abort', () => {
      waiting.delete(question.id);
      reject(new Error('Nobody waits for the answer any more.'));
    });
    run(`window.ask(${JSON.stringify(question)});`);
  });
}

async function fieldsOf(form: FormData): Promise<Question['form']> {
  const fields: NonNullable<Question['form']> = [];
  // The types of React Native do not know `entries`, which Expo adds to its FormData
  for (const [name, value] of (form as unknown as { entries: () => Iterable<[string, string | File]> }).entries()) {
    fields.push([name, typeof value === 'string' ? value : { name: value.name, type: value.type || 'image/jpeg', base64: await value.base64() }]);
  }
  return fields;
}
