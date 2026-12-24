import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { t } from '../../i18n/index.ts';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { PaymentChannel } from '../../api/types.ts';
import { goTo } from '../../lib/leave.ts';
import { showToast } from '../../lib/toast.ts';

/** What is paid: the number of the expense and the version the accountant saw. */
export interface Payable {
  id: number;
  rowVersion: string;
}

/** The order changes the list, the pages of its expenses and the numbers on the home page. */
export const changedByOrder = ['payments', 'dashboard', 'expenses', 'expense'] as const;

/**
 * Makes a payment order. Through the bank: the browser goes to the page of the bank, because only there a person can confirm it.
 * With a file: the page of the order opens, where the file is.
 */
export function usePay() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => Promise.all(changedByOrder.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  const pay = useMutation({
    mutationFn: ({ channel, items }: { channel: PaymentChannel; items: readonly Payable[] }) =>
      unwrap(api.POST('/api/v1/payments/orders', { body: { channel, items: items.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) } })),
    onSuccess: async (order) => {
      if (order.confirmUrl !== null) {
        goTo(order.confirmUrl); // the page is left as it is, a list that empties itself would only confuse
        return;
      }
      void navigate(`/payments/orders/${order.id}`);
      await refresh();
    },
    onError: async (error) => {
      showToast(t('No order was made: {{error}}', { error: errorMessage(error) }), 'danger');
      await refresh(); // perhaps somebody else was faster
    },
  });

  // "Back" from the bank can show the page exactly as it was left, with the button still busy
  const { reset } = pay;
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      reset();
      void queryClient.invalidateQueries();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [reset, queryClient]);

  // After success the browser is still on its way to the bank: a second press would only get an error
  return { send: pay.mutate, busy: pay.isPending || pay.isSuccess };
}
