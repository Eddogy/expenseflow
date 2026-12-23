import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import { receiptFileUrl } from '../../api/files.ts';
import type { DocumentType, ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { StatusIcon } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatDateTime, formatFileSize, formatMoney, formatPercent } from '../../lib/format.ts';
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

// The expense page and the manager's decision show the same things: data, document and history, each in one place.

interface ExpenseOverviewProps {
  expense: ExpenseView;
  isOwn: boolean; // my own expense: the "Employee" line is not needed
  canEdit?: boolean; // can it be edited: then the file has "Remove", and after a rejection there is advice on what to do
  canOpenReceipts?: boolean; // can the file be opened (the administrator cannot)
  onDeleteReceipt?: (receiptId: number) => void;
  upload?: ReactNode; // the area for adding a file (only when editing is allowed)
  children?: ReactNode; // extra content after the document (the comment of the manager's decision)
}

export function ExpenseOverview({ expense: e, isOwn, canEdit = false, canOpenReceipts = false, onDeleteReceipt, upload, children }: ExpenseOverviewProps) {
  const { t } = useTranslation();
  return (
    <div className="expense-view">
      <section className="expense-part expense-data" aria-labelledby="expense-data-title">
        <h2 id="expense-data-title">{t('Details')}</h2>
        {/* Each pair of <dl> has its own <div>, so that it is one cell of the grid */}
        <dl className="expense-fields">
          <div className="span-2">
            <dt>{t('Amount incl. VAT')}</dt>
            <dd className="expense-amount">
              {formatMoney(e.amount)}
              <span>
                {t('VAT {{amount}} ({{rate}})', { amount: formatMoney(e.vatAmount), rate: formatPercent(e.vatRate) })}
              </span>
            </dd>
          </div>
          <div>
            <dt>{t('Date')}</dt>
            <dd>{formatDate(e.expenseDate)}</dd>
          </div>
          <div>
            <dt>{t('Vendor')}</dt>
            <dd>{e.vendorName}</dd>
          </div>
          <div>
            <dt>{t('Project')}</dt>
            <dd>
              {e.projectCode} <span className="muted">{e.projectName}</span>
            </dd>
          </div>
          <div>
            <dt>{t('Category')}</dt>
            <dd>{categoryLabel(e.category)}</dd>
          </div>
          {!isOwn && (
            <div>
              <dt>{t('Employee')}</dt>
              <dd>{e.employeeName}</dd>
            </div>
          )}
          <div className="span-2">
            <dt>{t('Description')}</dt>
            <dd>{e.description}</dd>
          </div>
          {/* "Participants and purpose": only for client entertainment */}
          {e.participants && (
            <div className="span-2">
              <dt>{t('Participants and purpose')}</dt>
              <dd>{e.participants}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className="expense-part expense-doc" aria-labelledby="expense-doc-title">
        <h2 id="expense-doc-title">{t('Document')}</h2>
        <p className="expense-doc-name">
          {documentTypeLabel(e.documentType)}, {t('no.')} <span className="mono">{e.receiptNumber}</span>
        </p>
        <ReceiptFiles receipts={e.receipts} canOpen={canOpenReceipts} onDelete={canEdit ? onDeleteReceipt : undefined} />
        {upload}
      </section>

      {children && <div className="expense-part expense-extra">{children}</div>}

      <section className="expense-part expense-flow" aria-labelledby="expense-flow-title">
        <h2 id="expense-flow-title">{t('Progress')}</h2>
        <ExpenseFlow expense={e} canEdit={canEdit} />
      </section>
    </div>
  );
}

// On the screen it is a "document", not a "receipt": the proof can also be an invoice. In the code it stays Receipt.
function ReceiptFiles({ receipts, canOpen, onDelete }: { receipts: readonly ReceiptView[]; canOpen: boolean; onDelete?: (receiptId: number) => void }) {
  const { t } = useTranslation();
  // An expense without a document cannot be approved
  if (receipts.length === 0) {
    return <p className="expense-doc-missing">{t('There is no file yet, and without one the manager cannot approve the expense. A receipt, an invoice or a screenshot of the bank transaction will do.')}</p>;
  }
  return (
    <ul className="file-list">
      {receipts.map((r) => (
        <li key={r.id}>
          <Icon name="receipt" className="file-list-icon" />
          <span className="file-name">
            {/* The server gives the file only to those who may see it */}
            {canOpen ? (
              <a href={receiptFileUrl(r.id)} target="_blank" rel="noreferrer">
                {r.fileName}
              </a>
            ) : (
              r.fileName
            )}
            <small>
              {t('{{fileSize}}, uploaded {{uploadedAt}}', { fileSize: formatFileSize(r.fileSize), uploadedAt: formatDateTime(r.uploadedAt) })}
            </small>
          </span>
          {onDelete && <ConfirmButton label={t('Remove')} question={t('Remove the document "{{fileName}}"?', { fileName: r.fileName })} className="button button-small button-quiet" onConfirm={() => onDelete(r.id)} />}
        </li>
      ))}
    </ul>
  );
}

// An event of the history; status null – the step has not happened yet
interface FlowEvent {
  key: string;
  title: string;
  status: ExpenseStatus | null;
  note: string; // who and when (for a past step) or what is awaited (for a coming one)
  comment: string | null; // the manager's comment (shown as a quote)
  extra?: string; // an extra line, e.g. the payment number
  rejected: boolean;
}

// The history: past steps and the ones left until payment
function flowOf(e: ExpenseView, canEdit: boolean): FlowEvent[] {
  const events: FlowEvent[] = [{ key: 'submitted', title: t('Submitted'), status: 'Submitted', note: `${e.employeeName}, ${formatDateTime(e.createdAt)}`, comment: null, rejected: false }];
  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    const rejected = a.decision === 'Rejected';
    events.push({ key: `a${a.id}`, title: statusLabel(a.decision), status: a.decision, note: `${a.approverName}, ${formatDateTime(a.decidedAt)}`, comment: a.comment ?? null, rejected });
    // After a rejection there is another decision, or the expense is no longer "Rejected": so it was corrected and submitted again
    if (rejected && (i < decisions.length - 1 || e.status !== 'Rejected')) {
      events.push({ key: `r${a.id}`, title: t('Corrected and submitted again'), status: 'Submitted', note: e.employeeName, comment: null, rejected: false });
    }
  });
  if (e.paidAt) {
    events.push({ key: 'paid', title: t('Paid'), status: 'Paid', note: `${e.paidByName ?? t('Accounting')}, ${formatDateTime(e.paidAt)}`, comment: null, extra: e.paymentReference ? t('Payment no. {{paymentReference}}', { paymentReference: e.paymentReference }) : undefined, rejected: false });
  }

  const todo = (key: string, title: string, note: string): FlowEvent => ({ key, title, status: null, note, comment: null, rejected: false });
  if (e.status === 'Submitted') events.push(todo('t-approve', t('Approved'), t("Waiting for the manager's decision")), todo('t-pay', t('Paid'), ''));
  if (e.status === 'Approved') events.push(todo('t-pay', t('Paid'), t('Waiting for accounting')));
  if (e.status === 'Rejected') events.push(todo('t-fix', t('Submitted again'), canEdit ? t('Correct it and save, and the expense goes back to your manager') : t('Waiting for the employee to correct it')));
  return events;
}

function ExpenseFlow({ expense, canEdit }: { expense: ExpenseView; canEdit: boolean }) {
  return (
    <ol className="flow">
      {flowOf(expense, canEdit).map((ev) => (
        <li key={ev.key} className={ev.status === null ? 'flow-step is-todo' : ev.rejected ? 'flow-step is-rejected' : 'flow-step'}>
          {ev.status === null ? <span className="flow-todo" aria-hidden="true" /> : <StatusIcon status={ev.status} />}
          <div className="flow-text">
            <strong>{ev.title}</strong>
            {ev.note && <span>{ev.note}</span>}
            {ev.extra && <span className="mono">{ev.extra}</span>}
            {ev.comment && <q className="flow-comment">{ev.comment}</q>}
          </div>
        </li>
      ))}
    </ol>
  );
}
