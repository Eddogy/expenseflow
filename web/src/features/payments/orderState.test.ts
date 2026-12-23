import { describe, expect, it } from 'vitest';
import type { PaymentOrder } from '../../api/types.ts';
import { askAgainAfter, orderState } from './orderState.ts';

const line = (status: PaymentOrder['lines'][number]['status']): PaymentOrder['lines'][number] => ({
  expenseId: 1,
  employeeName: 'Paulius Jankauskas',
  iban: 'LT601010012345678901',
  vendorName: 'Oktana, UAB',
  amount: 10,
  status,
  reference: null,
  reason: null,
});

const order = (changes: Partial<PaymentOrder> = {}): PaymentOrder => ({
  id: 1,
  number: 'EF-20261223-ABCDEF',
  channel: 'Bank',
  status: 'Waiting',
  requestedAt: '2026-12-23T10:00:00Z',
  finishedAt: null,
  requestedByName: 'Gabija Žukauskienė',
  total: 10,
  paidTotal: 0,
  confirmUrl: 'https://bank.example/pay/1',
  canDecide: true,
  contact: 'Answered',
  lines: [line('Sent')],
  ...changes,
});

describe('orderState', () => {
  it.each([
    ['confirm', order()],
    ['someoneElse', order({ confirmUrl: null })],
    ['paying', order({ status: 'Processing' })],
    ['silent', order({ status: 'Processing', contact: 'Silent' })],
    ['unknown', order({ contact: 'Unknown' })],
    ['file', order({ channel: 'File', confirmUrl: null })],
    ['paid', order({ status: 'Finished', lines: [line('Accepted'), line('Accepted')] })],
    ['partly', order({ status: 'Finished', lines: [line('Accepted'), line('Rejected')] })],
    ['refused', order({ status: 'Finished', lines: [line('Rejected')] })],
    ['cancelled', order({ status: 'Cancelled', lines: [line('Cancelled')] })],
  ] as const)('%s', (expected, given) => expect(orderState(given)).toBe(expected));
});

describe('askAgainAfter', () => {
  it('asks while the bank can still say something', () => {
    expect(askAgainAfter(order())).toBe(3_000);
    expect(askAgainAfter(order({ status: 'Processing' }))).toBe(3_000);
  });
  it('asks less often when the bank is silent', () => expect(askAgainAfter(order({ contact: 'Silent' }))).toBe(10_000));
  it('stops when only a person can go on, or everything is over', () => {
    expect(askAgainAfter(order({ channel: 'File' }))).toBe(false);
    expect(askAgainAfter(order({ contact: 'Unknown' }))).toBe(false);
    expect(askAgainAfter(order({ status: 'Finished', lines: [line('Accepted')] }))).toBe(false);
    expect(askAgainAfter(undefined)).toBe(false);
  });
});
