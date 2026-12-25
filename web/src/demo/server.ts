import { useSyncExternalStore } from 'react';
import { liveOn } from '../lib/clock.ts';
import type { Answer, News, Question } from './messages.ts';
import { reopenFile } from './reopenFile.ts';

// The page's part of the demonstration: starts the server, hands questions over to it and remembers what was asked.

/** How the visitor wants the server to behave. */
export type Trouble = 'none' | 'slow' | 'off';

/** One request, for the list "what the page asks the server". */
export interface Asked {
  id: number;
  method: string;
  path: string;
  status: number;
  ms: number;
}

interface State {
  news: News | { kind: 'unsupported' };
  trouble: Trouble;
  asked: readonly Asked[];
}

const SLOW_MS = 2500;
const REMEMBERED = 40;

let state: State = { news: { kind: 'downloading', done: 0 }, trouble: 'none', asked: [] };
const listeners = new Set<() => void>();

function change(part: Partial<State>): void {
  state = { ...state, ...part };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useDemo = (): State => useSyncExternalStore(subscribe, () => state);

export const chooseTrouble = (trouble: Trouble): void => change({ trouble });

let passwordIsKnown: (password: string) => void;
/** The password of the sample people. Known once the server has started, so whoever needs it waits for the server. */
export const password = new Promise<string>((resolve) => {
  passwordIsKnown = resolve;
});

/** Starts everything; ready when requests of the page no longer go to the network. False – this browser cannot do it. */
export async function start(): Promise<boolean> {
  if (await reopenFile()) return new Promise(() => undefined); // the browser is already leaving this page

  try {
    await controlRequests();
  } catch {
    change({ news: { kind: 'unsupported' } }); // for example a private window of Firefox
    return false;
  }

  const server = new Worker(new URL('./workers/server.ts', import.meta.url), { type: 'module' });
  server.onmessage = (message: MessageEvent<News>) => {
    const news = message.data;
    change({ news });
    if (news.kind !== 'ready') return;
    liveOn(news.today);
    passwordIsKnown(news.password);
  };
  server.onerror = (event) => change({ news: { kind: 'failed', reason: event.message } });
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent<Question>) => handOver(server, event));
  navigator.serviceWorker.startMessages();
  return true;
}

async function controlRequests(): Promise<void> {
  const base = import.meta.env.BASE_URL;
  const registration = await navigator.serviceWorker.register(`${base}service-worker.js`, { scope: base });
  if (navigator.serviceWorker.controller !== null) return;
  const controlled = new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  registration.active?.postMessage('take this page too'); // after Ctrl+F5 the page is opened past the service worker
  await controlled;
}

function handOver(server: Worker, event: MessageEvent<Question>): void {
  const reply = event.ports[0];
  if (reply === undefined) return;
  const question = event.data;
  const asked = performance.now();
  const { trouble } = state;

  // We stand in the middle, so that the answer can be written down
  const middle = new MessageChannel();
  const answer = ({ status, headers, body }: Answer) => {
    reply.postMessage({ status, headers, body } satisfies Answer, [body.buffer]);
    remember(question, status, performance.now() - asked);
  };
  middle.port1.onmessage = (message: MessageEvent<Answer>) => answer(message.data);

  if (trouble === 'off') answer({ status: 503, headers: {}, body: new Uint8Array() });
  else window.setTimeout(() => server.postMessage(question, [middle.port2, question.body]), trouble === 'slow' ? SLOW_MS : 0);
}

let count = 0;

function remember({ method, url }: Question, status: number, ms: number): void {
  const { pathname, search } = new URL(url);
  const path = pathname.slice(import.meta.env.BASE_URL.length - 1) + search;
  change({ asked: [{ id: ++count, method, path, status, ms: Math.round(ms) }, ...state.asked].slice(0, REMEMBERED) });
}
