import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/errors.ts';
import type { BatchPaymentResult, PaymentItem } from '../../api/types.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { formatAmount, formatIban, formatMoney } from '../../lib/format.ts';
import { showToast } from '../../lib/toast.ts';
import { totalAmount } from '../queue/filterQueue.ts';
import { PayByHand } from './PayByHand.tsx';
import { bankAnswer } from './bankAnswer.ts';
import { useBankPayment } from './useBankPayment.ts';

interface PaymentOrderProps {
  selected: readonly PaymentItem[];
  payable: readonly PaymentItem[]; // everything in the list that this person may pay
  onSelect: (ids: ReadonlySet<number>) => void;
  wide: boolean; // next to the list; on a narrow screen a bar at the bottom takes its place
}

/** One line for each person: the bank sends money to people, not to expenses. */
function byPerson(items: readonly PaymentItem[]) {
  const people = new Map<number, PaymentItem[]>();
  for (const item of items) people.set(item.employeeId, [...(people.get(item.employeeId) ?? []), item]);
  return [...people.values()];
}

/** The payment order that fills up while expenses are ticked: who gets how much. After sending it becomes the receipt of the bank. */
export function PaymentOrder({ selected, payable, onSelect, wide }: PaymentOrderProps) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<BatchPaymentResult | null>(null);
  const pay = useBankPayment((result) => {
    setAnswer(result);
    onSelect(new Set());
    if (!wide) showToast(bankAnswer(result), result.failedCount > 0 ? 'danger' : 'success');
  });
  const total = formatMoney(totalAmount(selected));

  const payButton = (
    <ConfirmButton
      label={pay.isPending ? t('Sending…') : t('Pay {{total}}', { total })}
      className={wide ? 'button button-main button-wide' : 'button button-main button-small'}
      confirmClassName="button button-main"
      confirmLabel={t('Send to the bank')}
      disabled={pay.isPending}
      question={t('Send {{count}} payments to the bank, {{total}} in total? The bank returns the payment numbers and the expenses become paid.', { count: selected.length, total })}
      onConfirm={() => pay.mutate(selected, { onError: (error) => showToast(t('Could not send to the bank: {{error}}', { error: errorMessage(error) }), 'danger') })}
    />
  );

  if (!wide) {
    return (
      <SelectionBar count={selected.length} summary={t('{{count}} selected, {{total}} in total', { count: selected.length, total })} onClear={() => onSelect(new Set())}>
        {payButton}
      </SelectionBar>
    );
  }
  if (answer !== null && selected.length === 0) return <BankReceipt answer={answer} onClose={() => setAnswer(null)} />;

  const [only] = selected;
  return (
    <section className="slip torn pay-order" aria-label={t('Payment order')}>
      <p className="slip-shop">{t('Payment order')}</p>
      <hr />
      {only === undefined ? (
        <p className="slip-center pay-order-empty">{t('Tick the expenses to pay. Here you will see who gets how much.')}</p>
      ) : (
        <ul className="pay-people">
          {byPerson(selected).map((items) => (
            <li key={items[0]?.employeeId}>
              <span className="slip-line">
                <b>{items[0]?.employeeName}</b>
                <b>{formatAmount(totalAmount(items))}</b>
              </span>
              <span>{formatIban(items[0]?.iban ?? '')}</span>
              {items.length > 1 && <span>{t('{{count}} expenses', { count: items.length })}</span>}
            </li>
          ))}
        </ul>
      )}
      <hr />
      <p className="slip-line slip-total" aria-live="polite">
        <span>{t('TOTAL EUR')}</span>
        <span>{formatAmount(totalAmount(selected))}</span>
      </p>
      <div className="pay-order-actions">
        {only !== undefined && payButton}
        {only !== undefined && (
          <button type="button" className="button button-quiet" onClick={() => onSelect(new Set())}>
            {t('Clear selection')}
          </button>
        )}
        {only === undefined && payable.length > 0 && (
          <button type="button" className="button button-second button-wide" onClick={() => onSelect(new Set(payable.map((p) => p.id)))}>
            {t('Select all {{count}}', { count: payable.length })}
          </button>
        )}
        {/* Cash or another bank: only for one expense, and not for one the bank is still working on */}
        {selected.length === 1 && only !== undefined && !only.transferSentAt && <PayByHand key={only.id} expense={only} />}
      </div>
    </section>
  );
}

/** What the bank answered: the number of every payment, or why it was refused. */
function BankReceipt({ answer, onClose }: { answer: BatchPaymentResult; onClose: () => void }) {
  const { t } = useTranslation();
  const paid = answer.lines.filter((l) => l.paid);
  const refused = answer.lines.filter((l) => !l.paid);
  return (
    <section className="slip torn pay-order" role="status" aria-label={t('Answer of the bank')}>
      <p className="slip-shop">{t('Answer of the bank')}</p>
      <hr />
      <ul className="pay-people">
        {paid.map((l) => (
          <li key={l.expenseId}>
            <b>#{l.expenseId}</b>
            <span>{l.paymentReference}</span>
          </li>
        ))}
        {refused.map((l) => (
          <li key={l.expenseId} className="is-refused">
            <b>{t('#{{id}} not paid', { id: l.expenseId })}</b>
            <span>{l.error}</span>
          </li>
        ))}
      </ul>
      <hr />
      <p className="slip-line slip-total">
        <span>{t('PAID EUR')}</span>
        <span>{formatAmount(answer.paidAmount)}</span>
      </p>
      <div className="pay-order-actions">
        <button type="button" className="button button-second button-wide" onClick={onClose}>
          {t('Next payment order')}
        </button>
      </div>
      {paid.length > 0 && <p className="stamp pay-stamp">{t('Paid')}</p>}
    </section>
  );
}
