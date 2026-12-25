import type { ApprovalQueueItem, PaymentItem } from '@/api/types';

import { lacksDocument } from './labels';

/** Added up in cents, so that 0.1 + 0.2 stays 0.3. */
export const totalOf = (items: readonly { amount: number }[]): number => items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;

/** The earliest of the days written as 2026-11-23. */
export const oldest = (days: readonly string[]): string => days.reduce((first, day) => (day < first ? day : first), days[0] ?? '');

/** Only with a document, without warnings and without a talk. The manager has to look at the others one by one. */
export const canApproveTogether = (e: ApprovalQueueItem): boolean => !lacksDocument(e) && e.warnings.length === 0 && !e.waitsForAnswer && e.answer === null;

export interface Payee {
  id: number;
  name: string;
  iban: string;
  items: PaymentItem[];
}

/** The bank sends money to people, not to expenses. Whoever waits for the largest amount is first. */
export function byPerson(items: readonly PaymentItem[]): Payee[] {
  const people = new Map<number, Payee>();
  for (const item of items) {
    const person = people.get(item.employeeId) ?? { id: item.employeeId, name: item.employeeName, iban: item.iban, items: [] };
    person.items.push(item);
    people.set(item.employeeId, person);
  }
  return [...people.values()].sort((a, b) => totalOf(b.items) - totalOf(a.items));
}
