import type { ExpenseDetails, ExpenseStatus } from '@/api/types';
import { t } from '@/i18n';

import { formatDateTimeLt as formatDateTime } from './format';
import { statusLabel } from './labels';

// The same history as on the website (web/src/features/expenses/expenseHistory.ts).

/** What the history needs to know about an expense. */
export type HistoryOf = Pick<
  ExpenseDetails,
  'status' | 'employeeName' | 'createdAt' | 'submittedAt' | 'waitsForAnswer' | 'approvals' | 'messages' | 'paidAt' | 'paidByName' | 'paymentReference' | 'companyCard'
>;

/** A line of the history. */
export interface HistoryEvent {
  key: string;
  title: string;
  look: ExpenseStatus | 'talk' | 'todo'; // "talk" changes nothing in the expense, "todo" has not happened yet
  who: string; // for a coming step – what is awaited
  when: string;
  words?: string | null; // what the person wrote
}

const DAY = 86_400_000;

/** Whole days that have passed, at least 0. */
export const daysSince = (from: string, now = new Date()) => Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / DAY));

/** Past steps in the order they happened, and the ones left until the money is paid. */
export function historyOf(e: HistoryOf, canEdit: boolean, now = new Date()): HistoryEvent[] {
  const past: (HistoryEvent & { at: string })[] = [
    { key: 'submitted', at: e.createdAt, title: t('Submitted'), look: 'Submitted', who: e.employeeName, when: formatDateTime(e.createdAt) },
  ];

  for (const m of e.messages) {
    const title = m.kind === 'Question' ? t('Question') : m.kind === 'Answer' ? t('Answer') : t('Reminder');
    past.push({ key: `m${m.id}`, at: m.sentAt, title, look: 'talk', who: m.authorName, when: formatDateTime(m.sentAt), words: m.text });
  }

  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    past.push({ key: `a${a.id}`, at: a.decidedAt, title: statusLabel(a.decision), look: a.decision, who: a.approverName, when: formatDateTime(a.decidedAt), words: a.comment });
    // After a rejection there is another decision, or the expense is no longer "Rejected": so it was corrected and submitted again.
    // Only the last time of handing in is known; for an earlier one the line has no date.
    if (a.decision === 'Rejected' && (i < decisions.length - 1 || e.status !== 'Rejected')) {
      const known = e.submittedAt > a.decidedAt && !decisions.slice(i + 1).some((later) => later.decidedAt < e.submittedAt);
      past.push({
        key: `r${a.id}`,
        at: known ? e.submittedAt : a.decidedAt,
        title: t('Corrected and submitted again'),
        look: 'Submitted',
        who: e.employeeName,
        when: known ? formatDateTime(e.submittedAt) : '',
      });
    }
  });

  if (e.paidAt && e.companyCard) {
    past.push({ key: 'paid', at: e.paidAt, title: t('Paid'), look: 'Paid', who: t("With the company's bank card, nothing to pay back"), when: '' });
  } else if (e.paidAt) {
    const number = e.paymentReference ? `, ${t('Payment no. {{paymentReference}}', { paymentReference: e.paymentReference })}` : '';
    past.push({ key: 'paid', at: e.paidAt, title: t('Paid'), look: 'Paid', who: `${e.paidByName ?? t('Accounting')}${number}`, when: formatDateTime(e.paidAt) });
  }

  // The sort is stable: lines of the same moment stay as they were added
  const events: HistoryEvent[] = past.sort((a, b) => a.at.localeCompare(b.at));

  const todo = (key: string, title: string, who: string): HistoryEvent => ({ key, title, look: 'todo', who, when: '' });
  if (e.status === 'Submitted') {
    const days = daysSince(e.submittedAt, now);
    const waits = e.waitsForAnswer
      ? t('Waiting for the answer of {{name}}', { name: e.employeeName })
      : days === 0
        ? t("Waiting for the manager's decision")
        : t("Waiting for the manager's decision, {{count}} days already", { count: days });
    events.push(todo('t-approve', t('Approved'), waits));
    if (!e.companyCard) events.push(todo('t-pay', t('Paid'), '')); // with the company's card the approval is the last step
  }
  if (e.status === 'Approved') events.push(todo('t-pay', t('Paid'), t('Waiting for accounting')));
  if (e.status === 'Rejected') events.push(todo('t-fix', t('Submitted again'), canEdit ? t('Correct it and save, and the expense goes back to your manager') : t('Waiting for the employee to correct it')));
  return events;
}

/** Why the expense came back; undefined when it is not waiting for a correction. */
export function lastRejection(e: ExpenseDetails) {
  if (e.status !== 'Rejected') return undefined;
  return e.approvals
    .filter((a) => a.decision === 'Rejected')
    .sort((a, b) => a.decidedAt.localeCompare(b.decidedAt))
    .pop();
}
