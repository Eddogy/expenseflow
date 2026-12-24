import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { t as translate } from '../../i18n/index.ts';
import type { PaymentOrder } from '../../api/types.ts';
import { Icon } from '../../components/Icon.tsx';
import { formatMoney } from '../../lib/format.ts';
import { orderState } from './orderState.ts';

/** What an unfinished order waits for, in a few words. */
function waitsFor(order: PaymentOrder): string {
  const state = orderState(order);
  if (state === 'confirm') return translate('Confirm it in the bank');
  if (state === 'file') return translate('Give the file to the bank');
  if (state === 'someoneElse') return translate('{{name}} has to confirm it', { name: order.requestedByName });
  return translate('The bank is paying');
}

/** Orders that are not finished yet. Their expenses are not in the list below, so without this strip they would seem lost. */
export function OpenOrders({ orders }: { orders: readonly PaymentOrder[] }) {
  const { t } = useTranslation();
  if (orders.length === 0) return null;
  return (
    <section className="open-orders" aria-labelledby="open-orders">
      <h2 id="open-orders">{t('Not finished yet')}</h2>
      <ul className="ledger">
        {orders.map((order) => (
          <li key={order.id}>
            <Link to={`/payments/orders/${order.id}`}>
              <Icon name="history" />
              <span>
                {waitsFor(order)}
                <small>{order.number}</small>
              </span>
              <b>{formatMoney(order.total)}</b>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
