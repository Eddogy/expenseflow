import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../../api/client.ts';
import type { BatchPaymentResult } from '../../api/types.ts';

/** What is paid: the number of the expense and the version the accountant saw. */
export interface Payable {
  id: number;
  rowVersion: string;
}

/** Sends expenses to the bank through our server. The bank returns the payment numbers and the expenses become paid. */
export function useBankPayment(onSent: (result: BatchPaymentResult) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: readonly Payable[]) => unwrap(api.POST('/api/v1/payments/batch', { body: { items: items.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) } })),
    onSuccess: async (result) => {
      onSent(result);
      await Promise.all(['payments', 'dashboard', 'expenses', 'expense'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
  });
}
