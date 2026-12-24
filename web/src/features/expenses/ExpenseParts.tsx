import { useTranslation } from 'react-i18next';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { formatDate, formatMoney, formatPercent } from '../../lib/format.ts';
import { categoryLabel, documentTypeLabel } from '../../lib/labels.ts';
import { canNameBuyer } from '../../lib/vat.ts';
import { historyOf } from './expenseHistory.ts';
import { RemindButton } from './RemindButton.tsx';

// The parts of one expense. The expense page and the manager's desk show the same things in the same way.

/** The amount and under it the data, line by line, as on a receipt. isOwn – my own expense does not need my name. */
export function ExpenseFacts({ expense: e, isOwn = false }: { expense: ExpenseDetailsDto; isOwn?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="sheet-amount">{formatMoney(e.amount)}</p>
      <p className="sheet-vat">
        {e.trip
          ? `${t('{{count}} days', { count: e.trip.days })}, ${e.trip.countryName}`
          : t('VAT {{amount}} ({{rate}})', { amount: formatMoney(e.vatAmount), rate: formatPercent(e.vatRate) })}
      </p>
      <dl className="lines">
        {!isOwn && <Line name={t('Employee')} value={e.employeeName} />}
        {!e.trip && <Line name={t('Vendor')} value={e.vendorName} />}
        <Line name={e.trip ? t('Return') : t('Date')} value={formatDate(e.expenseDate)} />
        <Line name={t('Category')} value={categoryLabel(e.category)} />
        <Line name={t('Project')} value={`${e.projectCode} ${e.projectName}`} />
        <Line name={documentTypeLabel(e.documentType)} value={`${t('no.')} ${e.receiptNumber}`} />
        {canNameBuyer(e.documentType, e.category, e.amount) && <Line name={t('Company on the receipt')} value={e.buyerNamed ? t('Yes') : t('No')} />}
        <Line name={e.trip ? t('Purpose of the trip') : t('Description')} value={e.description} />
        {/* Only for client entertainment */}
        {e.participants && <Line name={t('Participants and purpose')} value={e.participants} />}
        {/* One's own money is the usual case, so only the card is mentioned */}
        {e.companyCard && <Line name={t('Paid with')} value={t("Company's bank card")} />}
      </dl>
    </>
  );
}

function Line({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** The past and the coming steps. The author of a waiting expense also gets the button that reminds the manager. */
export function ExpenseHistory({ expense, canEdit = false }: { expense: ExpenseDetailsDto; canEdit?: boolean }) {
  const { t } = useTranslation();
  return (
    <ol className="history" aria-label={t('Progress')}>
      {historyOf(expense, canEdit).map((event) => (
        <li key={event.key} className={event.look === 'todo' ? 'is-todo' : event.look === 'talk' ? 'is-talk' : undefined}>
          <span className={event.look === 'todo' || event.look === 'talk' ? 'status' : `status status-${event.look.toLowerCase()}`}>{event.title}</span>
          {event.when && <time>{event.when}</time>}
          {event.who && <p>{event.who}</p>}
          {event.words && <q>{event.words}</q>}
          {event.key === 't-approve' && expense.permissions.canRemind && <RemindButton expenseId={expense.id} />}
        </li>
      ))}
    </ol>
  );
}
