import type { PaymentOrder } from '@/api/types';

// The same as on the website (web/src/features/payments/orderState.ts).

/** What a person sees: the state of the order together with what the bank has said last. */
export type OrderState =
  | 'confirm' // the person has to confirm it in the bank
  | 'someoneElse' // somebody else has to
  | 'paying'
  | 'silent' // the bank does not answer
  | 'unknown' // the bank does not know the order, so a person has to decide
  | 'file' // the file waits to be given to the bank
  | 'paid'
  | 'partly'
  | 'refused'
  | 'cancelled';

export function orderState(order: PaymentOrder): OrderState {
  if (order.status === 'Cancelled') return 'cancelled';
  if (order.status === 'Finished') {
    const paid = order.lines.filter((l) => l.status === 'Accepted').length;
    if (paid === order.lines.length) return 'paid';
    return paid > 0 ? 'partly' : 'refused';
  }
  if (order.channel === 'File') return 'file';
  if (order.contact === 'Unknown') return 'unknown';
  if (order.contact === 'Silent') return 'silent';
  if (order.status === 'Processing') return 'paying';
  return order.confirmUrl === null ? 'someoneElse' : 'confirm';
}

/** How soon to ask the bank again, in milliseconds; false – there is nothing to wait for. */
export function askAgainAfter(order: PaymentOrder | undefined): number | false {
  if (order === undefined) return false;
  const state = orderState(order);
  if (state === 'silent') return 10_000;
  return state === 'confirm' || state === 'someoneElse' || state === 'paying' ? 3_000 : false;
}
