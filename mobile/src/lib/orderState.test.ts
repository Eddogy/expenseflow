import type { PaymentOrder } from '@/api/types';

import { askAgainAfter, orderState, type OrderState } from './orderState';

const order = (change: Partial<PaymentOrder>): PaymentOrder =>
  ({ status: 'Waiting', channel: 'Bank', contact: 'Answered', confirmUrl: 'https://bank.example/pay/1', lines: [{ status: 'Sent' }], ...change }) as PaymentOrder;
const finished = (...statuses: string[]) => order({ status: 'Finished', lines: statuses.map((status) => ({ status })) as PaymentOrder['lines'] });

describe('a payment order', () => {
  it.each<[OrderState, PaymentOrder]>([
    ['confirm', order({})],
    ['someoneElse', order({ confirmUrl: null })],
    ['paying', order({ status: 'Processing' })],
    ['silent', order({ contact: 'Silent' })],
    ['unknown', order({ contact: 'Unknown' })],
    ['file', order({ channel: 'File' })],
    ['paid', finished('Accepted', 'Accepted')],
    ['partly', finished('Accepted', 'Rejected')],
    ['refused', finished('Rejected')],
    ['cancelled', order({ status: 'Cancelled' })],
  ])('is "%s"', (state, given) => expect(orderState(given)).toBe(state));

  it('asks the bank again only while something can still change', () => {
    expect(askAgainAfter(order({}))).toBe(3_000);
    expect(askAgainAfter(order({ contact: 'Silent' }))).toBe(10_000); // a silent bank is not hurried
    expect(askAgainAfter(finished('Accepted'))).toBe(false);
    expect(askAgainAfter(undefined)).toBe(false);
  });
});
