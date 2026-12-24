import { useTranslation } from 'react-i18next';
import type { PaymentDesk, PaymentItem } from '../../api/types.ts';
import { SelectionBar } from '../../components/SelectionBar.tsx';
import { formatAmount, formatIban, formatMoney } from '../../lib/format.ts';
import { totalAmount } from '../queue/filterQueue.ts';
import { PayByHand } from './PayByHand.tsx';
import { usePay } from './usePay.ts';

interface NewOrderProps {
  selected: readonly PaymentItem[];
  payable: readonly PaymentItem[]; // everything in the list that this person may pay
  onSelect: (ids: ReadonlySet<number>) => void;
  ways: Pick<PaymentDesk, 'canPayThroughBank' | 'canPayWithFile'>;
  wide: boolean; // next to the list; on a narrow screen a bar at the bottom takes its place
}

/** One line for each person: the bank sends money to people, not to expenses. */
function byPerson(items: readonly PaymentItem[]) {
  const people = new Map<number, PaymentItem[]>();
  for (const item of items) people.set(item.employeeId, [...(people.get(item.employeeId) ?? []), item]);
  return [...people.values()];
}

/** The payment order that fills up while expenses are ticked: who gets how much. */
export function NewOrder({ selected, payable, onSelect, ways, wide }: NewOrderProps) {
  const { t } = useTranslation();
  const { send, busy } = usePay();
  const total = formatMoney(totalAmount(selected));
  const [only] = selected;

  // No question "are you sure": nothing is paid until the order is confirmed in the bank, and the bank shows it once more
  const bankButton = ways.canPayThroughBank && (
    <button
      type="button"
      className={`button button-main ${wide ? 'button-wide' : 'button-small'}${busy ? ' is-busy' : ''}`}
      disabled={busy}
      onClick={() => send({ channel: 'Bank', items: selected })}
    >
      {busy ? t('Opening the bank…') : t('Pay {{total}}', { total })}
    </button>
  );
  // A company without a link to its bank pays with a file, so then it is the main button
  const fileButton = ways.canPayWithFile && (
    <button
      type="button"
      className={`button ${ways.canPayThroughBank ? 'button-second' : 'button-main'} ${wide ? 'button-wide' : 'button-small'}`}
      disabled={busy}
      onClick={() => send({ channel: 'File', items: selected })}
    >
      {ways.canPayThroughBank ? t('File for the bank') : t('Make a file for the bank')}
    </button>
  );

  if (!wide) {
    return (
      <SelectionBar count={selected.length} summary={t('{{count}} selected, {{total}} in total', { count: selected.length, total })} onClear={() => onSelect(new Set())}>
        {fileButton}
        {bankButton}
      </SelectionBar>
    );
  }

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
        {only !== undefined && (
          <>
            {bankButton}
            {fileButton}
            {!ways.canPayThroughBank && !ways.canPayWithFile && selected.length > 1 && (
              <p className="field-hint">{t('The account of the company is not set up yet, so expenses are paid one by one.')}</p>
            )}
            <button type="button" className="button button-quiet" onClick={() => onSelect(new Set())}>
              {t('Clear selection')}
            </button>
          </>
        )}
        {only === undefined && payable.length > 0 && (
          <button type="button" className="button button-second button-wide" onClick={() => onSelect(new Set(payable.map((p) => p.id)))}>
            {t('Select all {{count}}', { count: payable.length })}
          </button>
        )}
        {/* Cash or another bank: only for one expense */}
        {selected.length === 1 && only !== undefined && <PayByHand key={only.id} expense={only} />}
      </div>
    </section>
  );
}
