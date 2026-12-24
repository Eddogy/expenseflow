import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { downloadFile } from '../../api/files.ts';
import { paymentOrderQuery } from '../../api/queries.ts';
import type { PaymentOrder } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { formatMoney } from '../../lib/format.ts';
import { onLinkOut } from '../../lib/leave.ts';
import { showToast } from '../../lib/toast.ts';
import { orderState } from './orderState.ts';

/** Where the order is now and what the person can do about it: one sentence, one explanation, at most three buttons. */
export function OrderProgress({ order }: { order: PaymentOrder }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const state = orderState(order);
  const total = formatMoney(order.total);
  const paidCount = order.lines.filter((l) => l.status === 'Accepted').length;

  const act = useMutation({
    mutationFn: (what: 'cancel' | 'paid') => {
      const params = { params: { path: { id: order.id } } };
      return unwrap(what === 'cancel' ? api.POST('/api/v1/payments/orders/{id}/cancel', params) : api.POST('/api/v1/payments/orders/{id}/paid', params));
    },
    onSuccess: (changed) => queryClient.setQueryData(paymentOrderQuery(order.id).queryKey, changed),
    onError: async (error) => {
      showToast(errorMessage(error), 'danger');
      await queryClient.invalidateQueries({ queryKey: ['payment-order', order.id] }); // somebody may have decided already
    },
  });
  const file = useMutation({
    mutationFn: () => downloadFile(`/api/v1/payments/orders/${order.id}/file`),
    onError: (error) => showToast(t('Could not download the file: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  const cancel = order.canDecide && (
    <button type="button" className="button button-quiet" disabled={act.isPending} onClick={() => act.mutate('cancel')}>
      {t('Cancel the order')}
    </button>
  );
  const next = (
    <Link to="/payments" className="button button-main">
      {t('Back to payments')}
    </Link>
  );

  switch (state) {
    case 'confirm':
      return (
        <Panel title={t('Confirm it in the bank')} text={t('The bank has the order, but it will pay only after you confirm it there.')} waiting>
          <a href={order.confirmUrl ?? undefined} className="button button-main" onClick={onLinkOut}>
            {t('Go to the bank')}
          </a>
          {cancel}
        </Panel>
      );
    case 'someoneElse':
      return (
        <Panel title={t('{{name}} has to confirm it', { name: order.requestedByName })} text={t('Only the person who made the order can confirm it in the bank.')} waiting>
          {cancel}
        </Panel>
      );
    case 'paying':
      return <Panel title={t('The bank is paying')} text={t('It usually takes a few seconds. You can close this page: the answer will be written down anyway.')} waiting />;
    case 'silent':
      return (
        <Panel title={t('The bank is not answering')} text={t('Nothing is lost. The order stays here, and the bank is asked again and again until it answers.')} waiting>
          {order.confirmUrl !== null && order.status === 'Waiting' && (
            <a href={order.confirmUrl} className="button button-second" onClick={onLinkOut}>
              {t('Go to the bank')}
            </a>
          )}
        </Panel>
      );
    case 'unknown':
      return (
        <Panel
          title={t('The bank does not know this order')}
          text={
            order.canDecide
              ? t('Look at the account of the company: has this money left? Until you answer, these expenses cannot be paid again.')
              : t('Another person has to look at the account of the company and decide, because your own expense is in this order.')
          }
        >
          {order.canDecide && (
            <>
              <MarkPaid total={total} busy={act.isPending} onConfirm={() => act.mutate('paid')} />
              <button type="button" className="button button-second" disabled={act.isPending} onClick={() => act.mutate('cancel')}>
                {t('No, cancel the order')}
              </button>
            </>
          )}
        </Panel>
      );
    case 'file':
      return (
        <Panel title={t('Give the file to your bank')}>
          <ol className="order-steps">
            <li>{t('Download the file.')}</li>
            <li>{t('On the website of your bank, open payments from a file (SEPA XML), upload it and confirm.')}</li>
            <li>{t('When the money has left the account, come back and say so here.')}</li>
          </ol>
          <button type="button" className={file.isPending ? 'button button-main is-busy' : 'button button-main'} disabled={file.isPending} onClick={() => file.mutate()}>
            {t('Download the file')}
          </button>
          {order.canDecide && (
            <>
              <MarkPaid total={total} busy={act.isPending} onConfirm={() => act.mutate('paid')} />
              <ConfirmButton
                label={t('Cancel the order')}
                className="button button-quiet"
                question={t('Cancel the order? If the file is already in the bank, delete it there too, or the bank will pay it.')}
                disabled={act.isPending}
                onConfirm={() => act.mutate('cancel')}
              />
            </>
          )}
        </Panel>
      );
    case 'paid':
      return (
        <Panel title={t('The money is on its way')} text={t('{{count}} expenses are paid, {{total}} in total.', { count: paidCount, total: formatMoney(order.paidTotal) })}>
          {next}
        </Panel>
      );
    case 'partly':
      return (
        <Panel title={t('The bank paid only a part')} text={t('{{total}} is paid. The refused expenses are back in the list, each with its reason.', { total: formatMoney(order.paidTotal) })}>
          {next}
        </Panel>
      );
    case 'refused':
      return (
        <Panel title={t('The bank refused the order')} text={t('No money has left. The expenses are back in the list.')}>
          {next}
        </Panel>
      );
    case 'cancelled':
      return (
        <Panel title={t('The order is cancelled')} text={t('No money has left. The expenses are back in the list.')}>
          {next}
        </Panel>
      );
  }
}

/** role="status": a screen reader hears when the answer of the bank changes the sentence. */
function Panel({ title, text, waiting = false, children }: { title: string; text?: string; waiting?: boolean; children?: ReactNode }) {
  return (
    <section className={waiting ? 'order-now is-waiting' : 'order-now'}>
      <div role="status">
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
      {children && <div className="order-actions">{children}</div>}
    </section>
  );
}

/** Here a person is believed, not the bank, so the question names the amount. */
function MarkPaid({ total, busy, onConfirm }: { total: string; busy: boolean; onConfirm: () => void }) {
  const { t } = useTranslation();
  return (
    <ConfirmButton
      label={t('The bank has paid')}
      className="button button-second"
      confirmClassName="button button-main"
      confirmLabel={t('Yes, it is paid')}
      question={t('Has {{total}} left the account of the company? All expenses of the order become paid, and this cannot be undone.', { total })}
      disabled={busy}
      onConfirm={onConfirm}
    />
  );
}
