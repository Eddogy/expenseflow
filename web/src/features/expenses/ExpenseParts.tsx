import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import type { DocumentType, ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { formatDate, formatDateTime, formatMoney, formatPercent } from '../../lib/format.ts';
import { categoryLabel, documentTypeLabel, statusLabel } from '../../lib/labels.ts';

export interface ExpenseView {
  id: number;
  employeeName: string;
  vendorName: string;
  projectCode: string;
  projectName: string;
  expenseDate: string;
  category: ExpenseCategory;
  documentType: DocumentType;
  receiptNumber: string;
  amount: number;
  vatAmount: number;
  vatRate: number;
  description: string;
  participants?: string | null;
  paymentReference?: string | null;
  status: ExpenseStatus;
  createdAt: string;
  paidAt?: string | null;
  paidByName?: string | null; // who paid (the accountant or the director)
  receipts: readonly ReceiptView[];
  approvals: readonly ApprovalView[];
}

export interface ReceiptView {
  id: number;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
}

export interface ApprovalView {
  id: number;
  approverName: string;
  decision: 'Approved' | 'Rejected';
  comment?: string | null;
  decidedAt: string;
}

// The parts of one expense. The expense page and the manager's desk show the same things in the same way.

/** The amount and under it the data, line by line, as on a receipt. isOwn – my own expense does not need my name. */
export function ExpenseFacts({ expense: e, isOwn = false }: { expense: ExpenseView; isOwn?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="sheet-amount">{formatMoney(e.amount)}</p>
      <p className="sheet-vat">{t('VAT {{amount}} ({{rate}})', { amount: formatMoney(e.vatAmount), rate: formatPercent(e.vatRate) })}</p>
      <dl className="lines">
        {!isOwn && <Line name={t('Employee')} value={e.employeeName} />}
        <Line name={t('Vendor')} value={e.vendorName} />
        <Line name={t('Date')} value={formatDate(e.expenseDate)} />
        <Line name={t('Category')} value={categoryLabel(e.category)} />
        <Line name={t('Project')} value={`${e.projectCode} ${e.projectName}`} />
        <Line name={documentTypeLabel(e.documentType)} value={`${t('no.')} ${e.receiptNumber}`} />
        <Line name={t('Description')} value={e.description} />
        {/* Only for client entertainment */}
        {e.participants && <Line name={t('Participants and purpose')} value={e.participants} />}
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

// A line of the history; status null – the step has not happened yet
interface HistoryEvent {
  key: string;
  title: string;
  status: ExpenseStatus | null;
  who: string; // for a coming step – what is awaited
  when: string;
  comment?: string | null; // the manager's words
}

/** Past steps and the ones left until the money is paid. */
function historyOf(e: ExpenseView, canEdit: boolean): HistoryEvent[] {
  const events: HistoryEvent[] = [{ key: 'submitted', title: t('Submitted'), status: 'Submitted', who: e.employeeName, when: formatDateTime(e.createdAt) }];
  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    events.push({ key: `a${a.id}`, title: statusLabel(a.decision), status: a.decision, who: a.approverName, when: formatDateTime(a.decidedAt), comment: a.comment });
    // After a rejection there is another decision, or the expense is no longer "Rejected": so it was corrected and submitted again
    if (a.decision === 'Rejected' && (i < decisions.length - 1 || e.status !== 'Rejected')) {
      events.push({ key: `r${a.id}`, title: t('Corrected and submitted again'), status: 'Submitted', who: e.employeeName, when: '' });
    }
  });
  if (e.paidAt) {
    const number = e.paymentReference ? `, ${t('Payment no. {{paymentReference}}', { paymentReference: e.paymentReference })}` : '';
    events.push({ key: 'paid', title: t('Paid'), status: 'Paid', who: `${e.paidByName ?? t('Accounting')}${number}`, when: formatDateTime(e.paidAt) });
  }

  const todo = (key: string, title: string, who: string): HistoryEvent => ({ key, title, status: null, who, when: '' });
  if (e.status === 'Submitted') events.push(todo('t-approve', t('Approved'), t("Waiting for the manager's decision")), todo('t-pay', t('Paid'), ''));
  if (e.status === 'Approved') events.push(todo('t-pay', t('Paid'), t('Waiting for accounting')));
  if (e.status === 'Rejected') events.push(todo('t-fix', t('Submitted again'), canEdit ? t('Correct it and save, and the expense goes back to your manager') : t('Waiting for the employee to correct it')));
  return events;
}

export function ExpenseHistory({ expense, canEdit = false }: { expense: ExpenseView; canEdit?: boolean }) {
  const { t } = useTranslation();
  return (
    <ol className="history" aria-label={t('Progress')}>
      {historyOf(expense, canEdit).map((event) => (
        <li key={event.key} className={event.status === null ? 'is-todo' : undefined}>
          <span className={event.status === null ? 'status' : `status status-${event.status.toLowerCase()}`}>{event.title}</span>
          {event.when && <time>{event.when}</time>}
          {event.who && <p>{event.who}</p>}
          {event.comment && <q>{event.comment}</q>}
        </li>
      ))}
    </ol>
  );
}
