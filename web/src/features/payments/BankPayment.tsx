import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { BatchPaymentResult, PaymentItem } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { showToast } from '../../lib/toast.ts';
import { formatMoney } from '../../lib/format.ts';
import { totalCents } from './filterPayments.ts';

// Payment through a bank: the selected expenses go to the bank, and the payment numbers are written in by themselves.
// The bank is simulated, and the website talks only to our server.

/** The selection bar with a confirmation (sending money cannot be undone). */
export function BankPayBar({ selected, onClear, onDone }: { selected: readonly PaymentItem[]; onClear: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const total = formatMoney(totalCents(selected) / 100);

  const pay = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/payments/batch', {
          // The version the accountant saw
          body: { items: selected.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) },
        }),
      ),
    onSuccess: async (result) => {
      const failed = result.lines.filter((l) => !l.paid);
      showToast(resultText(result), failed.length > 0 ? 'danger' : 'success');
      onDone();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['expense'] }),
      ]);
    },
    onError: (error) => showToast(t('Could not send to the bank: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  return (
    <SelectionBar count={selected.length} summary={t('{{count}} selected, {{total}} in total', { count: selected.length, total })} onClear={onClear}>
      <ConfirmButton
        label={pay.isPending ? t('Sending…') : t('Pay through the bank')}
        className="button button-main button-small"
        confirmClassName="button button-main"
        confirmLabel={t('Send to the bank')}
        disabled={pay.isPending}
        question={t('Send {{count}} payments to the bank, {{total}} in total? The bank returns the payment numbers and the expenses become paid.', { count: selected.length, total })}
        onConfirm={() => pay.mutate()}
      />
    </SelectionBar>
  );
}

/** One short sentence for the message: how many were accepted (up to 3 with numbers) and which ones the bank or the rules refused. */
function resultText(result: BatchPaymentResult): string {
  const paid = result.lines.filter((l) => l.paid);
  const failed = result.lines.filter((l) => !l.paid);
  const parts: string[] = [];
  if (paid.length > 0) {
    const numbers = paid.length <= 3 ? ` (${paid.map((l) => `#${l.expenseId} – ${l.paymentReference ?? ''}`).join(', ')})` : '';
    parts.push(t('The bank accepted {{count}} payments, {{total}} in total{{numbers}}.', { count: result.paidCount, total: formatMoney(result.paidAmount), numbers }));
  }
  if (failed.length > 0) parts.push(t('Not paid: {{list}}', { list: failed.map((l) => `#${l.expenseId} – ${l.error ?? ''}`).join(' ') }));
  return parts.join(' ');
}

/** Paying one expense on its own page: the same action and rules on the server. */
export function PayNowButton({ expenseId, rowVersion, amount, employeeName }: { expenseId: number; rowVersion: string; amount: number; employeeName: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pay = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/payments/batch', { body: { items: [{ expenseId, rowVersion }] } })),
    onSuccess: async (result) => {
      showToast(resultText(result), result.failedCount > 0 ? 'danger' : 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }),
        queryClient.invalidateQueries({ queryKey: ['payments'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
    },
    onError: (error) => showToast(t('Could not send to the bank: {{error}}', { error: errorMessage(error) }), 'danger'),
  });
  return (
    <ConfirmButton
      label={pay.isPending ? t('Sending…') : t('Pay through the bank')}
      className={pay.isPending ? 'button button-main is-busy' : 'button button-main'}
      confirmClassName="button button-main"
      confirmLabel={t('Send to the bank')}
      disabled={pay.isPending}
      question={t('Send a payment of {{amount}} to the bank? Expense #{{expenseId}}, recipient {{employeeName}}. The bank returns the payment number and the expense becomes paid.', { amount: formatMoney(amount), expenseId, employeeName })}
      onConfirm={() => pay.mutate()}
    />
  );
}
