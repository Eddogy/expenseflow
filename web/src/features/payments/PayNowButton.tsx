import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { paymentDeskQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { usePay } from './usePay.ts';

/** Paying one expense on its own page: the same action and rules on the server as for the whole list. */
export function PayNowButton({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const { send, busy } = usePay();
  const { data: ways } = useQuery(paymentDeskQuery());
  if (ways === undefined || !(ways.canPayThroughBank || ways.canPayWithFile)) return null; // then only the number of a payment can be typed in
  return (
    <button
      type="button"
      className={busy ? 'button button-main is-busy' : 'button button-main'}
      disabled={busy}
      onClick={() => send({ channel: ways.canPayThroughBank ? 'Bank' : 'File', items: [expense] })}
    >
      {busy && ways.canPayThroughBank ? t('Opening the bank…') : ways.canPayThroughBank ? t('Pay through the bank') : t('Make a file for the bank')}
    </button>
  );
}
