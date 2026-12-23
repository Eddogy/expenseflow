import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/errors.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { formatMoney } from '../../lib/format.ts';
import { showToast } from '../../lib/toast.ts';
import { bankAnswer } from './bankAnswer.ts';
import { useBankPayment } from './useBankPayment.ts';

/** Paying one expense on its own page: the same action and rules on the server as for the whole list. */
export function PayNowButton({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const pay = useBankPayment((result) => showToast(bankAnswer(result), result.failedCount > 0 ? 'danger' : 'success'));
  return (
    <ConfirmButton
      label={pay.isPending ? t('Sending…') : t('Pay through the bank')}
      className={pay.isPending ? 'button button-main is-busy' : 'button button-main'}
      confirmClassName="button button-main"
      confirmLabel={t('Send to the bank')}
      disabled={pay.isPending}
      question={t('Send a payment of {{amount}} to the bank? Expense #{{expenseId}}, recipient {{employeeName}}. The bank returns the payment number and the expense becomes paid.', {
        amount: formatMoney(expense.amount),
        expenseId: expense.id,
        employeeName: expense.employeeName,
      })}
      onConfirm={() => pay.mutate([expense], { onError: (error) => showToast(t('Could not send to the bank: {{error}}', { error: errorMessage(error) }), 'danger') })}
    />
  );
}
