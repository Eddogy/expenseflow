import { useTranslation } from 'react-i18next';
import type { PaymentOrder } from '../../api/types.ts';
import { formatAmount, formatDateTime, formatIban } from '../../lib/format.ts';
import { orderState } from './orderState.ts';

/** The order as a receipt: who gets how much, and under each name what the bank said about it. */
export function OrderSlip({ order }: { order: PaymentOrder }) {
  const { t } = useTranslation();
  const state = orderState(order);
  const stamp = state === 'paid' ? t('Paid') : state === 'partly' ? t('Partly paid') : state === 'refused' ? t('Refused') : state === 'cancelled' ? t('Cancelled') : null;
  return (
    <section className="slip torn order-slip" aria-label={t('Payment order')}>
      <p className="slip-shop">{order.number}</p>
      <p className="slip-center">{formatDateTime(order.requestedAt)}</p>
      <p className="slip-center">{order.requestedByName}</p>
      <hr />
      <ul className="pay-people">
        {order.lines.map((line) => (
          <li key={line.expenseId} className={line.status === 'Rejected' ? 'is-refused' : undefined}>
            <span className="slip-line">
              <b>{line.employeeName}</b>
              <b>{formatAmount(line.amount)}</b>
            </span>
            <span>{formatIban(line.iban)}</span>
            <span>
              #{line.expenseId} {line.vendorName}
            </span>
            {line.reference !== null && <span>{t('Payment no. {{reference}}', { reference: line.reference })}</span>}
            {line.reason !== null && <span>{line.reason}</span>}
          </li>
        ))}
      </ul>
      <hr />
      <p className="slip-line slip-total">
        <span>{t('TOTAL EUR')}</span>
        <span>{formatAmount(order.total)}</span>
      </p>
      {state === 'partly' && (
        <p className="slip-line">
          <span>{t('PAID EUR')}</span>
          <span>{formatAmount(order.paidTotal)}</span>
        </p>
      )}
      {stamp !== null && <p className={`stamp stamp-${state}`}>{stamp}</p>}
    </section>
  );
}
