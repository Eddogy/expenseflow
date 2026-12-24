import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/errors.ts';
import { paymentOrderQuery } from '../../api/queries.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { AccessDenied } from '../../components/RequireRole.tsx';
import { OrderProgress } from '../../features/payments/OrderProgress.tsx';
import { OrderSlip } from '../../features/payments/OrderSlip.tsx';
import { askAgainAfter, orderState } from '../../features/payments/orderState.ts';
import { changedByOrder } from '../../features/payments/usePay.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One payment order. The bank sends people back here, but the address proves nothing: what happened is asked from the bank by our server.
export function PaymentOrderPage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedOrder key={id} id={id} />;
}

function LoadedOrder({ id }: { id: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const query = useQuery({ ...paymentOrderQuery(id), refetchInterval: (q) => askAgainAfter(q.state.data) });
  const status = query.data?.status;

  // The order has moved on, so the lists and the expenses seen before are old
  useEffect(() => {
    if (status !== undefined) for (const key of changedByOrder) void queryClient.invalidateQueries({ queryKey: [key] });
  }, [status, queryClient]);

  const order = query.data;
  const state = order && orderState(order);
  const header = (
    <>
      <BackLink to="/payments">{t('Payments')}</BackLink>
      <PageHeader title={t('Payment order')} docTitle={order && t('Payment order {{number}}', { number: order.number })} bright={state === 'paying' || state === 'paid'} />
    </>
  );

  // One missed answer does not take the page away: the next question goes in a few seconds
  if (order === undefined) {
    if (query.isPending) return <>{header}<Loading /></>;
    if (query.error instanceof ApiError && query.error.status === 404) return <NotFoundPage />;
    if (query.error instanceof ApiError && query.error.status === 403) return <AccessDenied />;
    return <>{header}<ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  }

  return (
    <>
      {header}
      <div className="order">
        <OrderProgress order={order} />
        <OrderSlip order={order} />
      </div>
    </>
  );
}
