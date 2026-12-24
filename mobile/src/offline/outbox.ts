// Expenses that were submitted without a connection. They wait in the private folder of the app, together with the photo,
// and are sent as soon as the server can be reached. Nothing is lost when the phone is turned off.
import { Directory, File, Paths } from 'expo-file-system';

import { api, unwrap } from '@/api/client';
import { ApiError, isNetworkError } from '@/api/errors';
import type { ExpenseRequest } from '@/api/types';
import { uploadReceipt, type ReceiptPhoto } from '@/api/upload';

export interface WaitingExpense {
  key: string;
  request: ExpenseRequest;
  /** For the list: the request has only the number of the vendor. */
  vendorName: string;
  photo: ReceiptPhoto | null;
  /** The expense already reached the server, only the photo did not. */
  createdId: number | null;
  /** Why the server refused it; then the person has to correct it, and it is not sent again by itself. */
  problem: string | null;
}

export interface SendResult {
  sent: number;
  /** Expenses that reached the server without their photo, because the server refused the photo. */
  withoutPhoto: number[];
}

const folder = () => new Directory(Paths.document, 'outbox');
const listFile = () => new File(folder(), 'expenses.json');

let list: readonly WaitingExpense[] | null = null;
const listeners = new Set<() => void>();

export function waitingExpenses(): readonly WaitingExpense[] {
  if (list === null) {
    try {
      list = listFile().exists ? (JSON.parse(listFile().textSync()) as WaitingExpense[]) : [];
    } catch {
      list = []; // a damaged file must not stop the app
    }
  }
  return list;
}

export function onOutboxChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function save(next: readonly WaitingExpense[]) {
  folder().create({ intermediates: true, idempotent: true });
  listFile().writeSync(JSON.stringify(next));
  list = next;
  listeners.forEach((listener) => listener());
}

/** Keeps an expense for later. The photo is moved out of the cache, because Android may empty the cache at any time. */
export function keepForLater(expense: Omit<WaitingExpense, 'key' | 'problem'>): void {
  const key = `${Date.now()}`;
  let { photo } = expense;
  if (photo) {
    folder().create({ intermediates: true, idempotent: true });
    const kept = new File(folder(), `${key}.jpg`);
    new File(photo.uri).copySync(kept);
    photo = { ...photo, uri: kept.uri };
  }
  save([...waitingExpenses(), { ...expense, photo, key, problem: null }]);
}

export function removeWaiting(key: string): void {
  const photo = waitingExpenses().find((e) => e.key === key)?.photo;
  save(waitingExpenses().filter((e) => e.key !== key));
  if (photo) deleteQuietly(new File(photo.uri));
}

const change = (key: string, changes: Partial<WaitingExpense>) => save(waitingExpenses().map((e) => (e.key === key ? { ...e, ...changes } : e)));

function deleteQuietly(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // The expense is already sent; a file that stays behind harms nobody
  }
}

/** Another person signs in on this phone, or this one signs out: nothing of the previous one may stay. */
export function clearOutbox(): void {
  list = [];
  listeners.forEach((listener) => listener());
  try {
    if (folder().exists) folder().delete();
  } catch {
    // Nothing to do: the list in memory is already empty
  }
}

let sending: Promise<SendResult> | null = null;

/** Sends what waits, one after another. Calls made at the same time share one sending, so nothing is sent twice. */
export function sendWaiting(): Promise<SendResult> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

async function sendAll(): Promise<SendResult> {
  const result: SendResult = { sent: 0, withoutPhoto: [] };
  for (const { key } of waitingExpenses().filter((e) => e.problem === null)) {
    const expense = waitingExpenses().find((e) => e.key === key); // it may have been opened or removed in the meantime
    if (!expense) continue;
    try {
      let { createdId } = expense;
      if (createdId === null) {
        createdId = await create(expense.request);
        change(key, { createdId }); // remembered at once: if the photo fails now, the expense is not created again
      }
      if (expense.photo) {
        try {
          await uploadReceipt(createdId, expense.photo);
        } catch (error) {
          if (!(error instanceof ApiError) || !isFinal(error)) throw error;
          result.withoutPhoto.push(createdId);
        }
      }
      removeWaiting(key);
      result.sent += 1;
    } catch (error) {
      if (isNetworkError(error)) break; // still no connection: the others would fail too
      if (error instanceof ApiError && isFinal(error)) change(key, { problem: [error.message, ...Object.values(error.fieldErrors).flat()].join(' ') });
      else break; // a busy server or an ended session: later
    }
  }
  return result;
}

/**
 * Creates the expense. The connection may have broken when the server had already saved it but could not tell us;
 * the second time the server answers "a duplicate", and then the expense is found by its number instead of bothering the person.
 */
async function create(request: ExpenseRequest): Promise<number> {
  try {
    return (await unwrap(api.POST('/api/v1/expenses', { body: request }))).id;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 409) throw error;
    const { items } = await unwrap(api.GET('/api/v1/expenses', { params: { query: { search: request.receiptNumber } } }));
    const same = items.find(
      (e) => e.vendorId === request.vendorId && e.projectId === request.projectId && e.expenseDate === request.expenseDate && e.amount === request.amount && e.receiptNumber === request.receiptNumber && e.description === request.description,
    );
    if (!same) throw error;
    return same.id;
  }
}

/** Will the same request always get the same answer? A busy server (429, 5xx) and an ended session (401) are temporary. */
const isFinal = (error: ApiError) => error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;
