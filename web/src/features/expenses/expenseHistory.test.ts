import { describe, expect, it } from 'vitest';
import { historyOf, type HistoryOf } from './expenseHistory.ts';

const now = new Date('2026-09-20T09:00:00Z');

const expense = (change: Partial<HistoryOf> = {}): HistoryOf => ({
  status: 'Submitted',
  employeeName: 'Paulius Jankauskas',
  createdAt: '2026-09-10T08:00:00Z',
  submittedAt: '2026-09-10T08:00:00Z',
  waitsForAnswer: false,
  approvals: [],
  messages: [],
  paidAt: null,
  paidByName: null,
  paymentReference: null,
  companyCard: false,
  ...change,
});
const message = (id: number, kind: 'Question' | 'Answer' | 'Reminder', sentAt: string) => ({ id, kind, sentAt, authorName: 'Eglė Petrauskienė', text: kind });
const decision = (id: number, kind: 'Approved' | 'Rejected', decidedAt: string) => ({ id, decision: kind, decidedAt, approverName: 'Eglė Petrauskienė', comment: null });
const titles = (e: HistoryOf) => historyOf(e, false, now).map((x) => x.title);

describe('historyOf', () => {
  it('says how long the expense has waited', () => {
    expect(historyOf(expense(), false, now)[1]?.who).toBe("Waiting for the manager's decision, 10 days already");
    expect(historyOf(expense({ submittedAt: '2026-09-20T07:00:00Z' }), false, now)[1]?.who).toBe("Waiting for the manager's decision");
  });

  it('puts a question and an answer between the steps, in the order of time', () => {
    const e = expense({
      status: 'Approved',
      messages: [message(1, 'Question', '2026-09-11T08:00:00Z'), message(2, 'Answer', '2026-09-12T08:00:00Z')],
      approvals: [decision(1, 'Approved', '2026-09-13T08:00:00Z')],
    });
    expect(titles(e)).toEqual(['Submitted', 'Question', 'Answer', 'Approved', 'Paid']);
  });

  it('with the card of the company the approval is the last step', () => {
    expect(titles(expense({ companyCard: true }))).toEqual(['Submitted', 'Approved']);
    const paid = historyOf(expense({ companyCard: true, status: 'Paid', approvals: [decision(1, 'Approved', '2026-09-13T08:00:00Z')], paidAt: '2026-09-13T08:00:00Z' }), false, now);
    expect(paid.map((x) => x.title)).toEqual(['Submitted', 'Approved', 'Paid']);
    expect(paid[2]).toMatchObject({ who: "With the company's bank card, nothing to pay back", when: '' });
  });

  it('says who has the turn while a question is open', () => {
    const e = expense({ waitsForAnswer: true, messages: [message(1, 'Question', '2026-09-11T08:00:00Z')] });
    expect(historyOf(e, false, now).find((x) => x.key === 't-approve')?.who).toBe('Waiting for the answer of Paulius Jankauskas');
  });

  it('dates only the last correction, because the earlier times are not known', () => {
    const e = expense({
      submittedAt: '2026-09-15T08:00:00Z',
      approvals: [decision(1, 'Rejected', '2026-09-11T08:00:00Z'), decision(2, 'Rejected', '2026-09-14T08:00:00Z')],
    });
    const corrections = historyOf(e, false, now).filter((x) => x.key.startsWith('r'));
    expect(corrections.map((x) => x.when !== '')).toEqual([false, true]);
    expect(titles(e)).toEqual(['Submitted', 'Rejected', 'Corrected and submitted again', 'Rejected', 'Corrected and submitted again', 'Approved', 'Paid']);
  });
});
