import type { ApprovalQueueItem, PaymentItem } from '@/api/types';

import { byPerson, canApproveTogether, oldest, totalOf } from './queue';

const expense = { receiptCount: 1, category: 'Fuel', warnings: [], waitsForAnswer: false, answer: null } as unknown as ApprovalQueueItem;
const payment = (id: number, employeeId: number, amount: number) => ({ id, employeeId, employeeName: `Person ${employeeId}`, iban: 'LT', amount }) as PaymentItem;

describe('approving together', () => {
  it('takes an expense with a document and nothing to look at', () => expect(canApproveTogether(expense)).toBe(true));
  it('takes a per diem, which has no document', () => expect(canApproveTogether({ ...expense, receiptCount: 0, category: 'PerDiem' })).toBe(true));
  it.each([
    ['has no document', { receiptCount: 0 }],
    ['has a warning', { warnings: [{ code: 'duplicate', message: 'The same amount twice' }] }],
    ['waits for an answer', { waitsForAnswer: true }],
    ['has just been answered', { answer: 'It was a taxi' }],
  ])('leaves one that %s', (_why, change) => expect(canApproveTogether({ ...expense, ...change } as ApprovalQueueItem)).toBe(false));
});

describe('payments', () => {
  it('are added up in cents', () => expect(totalOf([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3));

  it('go to people, whoever waits for more is first', () => {
    const people = byPerson([payment(1, 7, 10), payment(2, 8, 50), payment(3, 7, 15)]);
    expect(people.map((p) => [p.name, p.items.map((i) => i.id)])).toEqual([
      ['Person 8', [2]],
      ['Person 7', [1, 3]],
    ]);
  });

  it('know the first day', () => expect(oldest(['2026-12-03', '2026-11-29', '2026-12-01'])).toBe('2026-11-29'));
});
