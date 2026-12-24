import { useIsFetching, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { expenseQuery } from '../../api/queries.ts';
import type { ApprovalQueueItem, ExpenseDetailsDto } from '../../api/types.ts';
import { usePersonId } from '../../auth/useAuth.ts';
import { WarningList } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Documents } from '../expenses/Documents.tsx';
import { PerDiemSlip } from '../trips/PerDiemSlip.tsx';
import { Talk } from './Talk.tsx';
import { ExpenseFacts, ExpenseHistory } from '../expenses/ExpenseParts.tsx';

export type DecisionKind = 'approve' | 'reject' | 'ask';

interface DecisionProps {
  id: number;
  inQueue: ApprovalQueueItem | undefined; // the server calculates the warnings together with the queue
  onDecided: (decision: DecisionKind) => void;
}

/** The document and next to it the sheet with the data and two buttons. */
export function Decision({ id, inQueue, onDecided }: DecisionProps) {
  const { t } = useTranslation();
  const query = useQuery(expenseQuery(id));
  if (query.isPending) return <Loading />;
  if (query.isError) {
    if ('status' in query.error && query.error.status === 404) return <Empty kind="search">{t('This expense was not found, or it is not from your team.')}</Empty>;
    return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <DecisionView key={id} expense={query.data} inQueue={inQueue} onDecided={onDecided} />;
}

function DecisionView({ expense, inQueue, onDecided }: Omit<DecisionProps, 'id'> & { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const personId = usePersonId(); // nobody can approve their own expense
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const canDecide = inQueue !== undefined && expense.permissions.canApprove;
  const hasProof = expense.trip !== null || expense.receipts.length > 0;

  // One text field serves the question, the reason of a rejection and a comment to an approval
  const decide = useMutation({
    // rowVersion is what the manager saw: if somebody has changed the expense since, the server answers 409
    mutationFn: (decision: DecisionKind) => {
      const params = { path: { expenseId: expense.id } };
      const { rowVersion } = expense;
      const words = comment.trim();
      if (decision === 'approve') return ensureOk(api.POST('/api/v1/approvals/{expenseId}/approve', { params, body: { comment: words || null, rowVersion } }));
      if (decision === 'reject') return ensureOk(api.POST('/api/v1/approvals/{expenseId}/reject', { params, body: { comment: words, rowVersion } }));
      return ensureOk(api.POST('/api/v1/approvals/{expenseId}/ask', { params, body: { text: words, rowVersion } }));
    },
    onSuccess: (_data, decision) => onDecided(decision),
  });

  // The list is loaded again by itself and this sheet is not, so the list knows first that the author has changed something
  const isLoading = useIsFetching({ queryKey: ['expense', expense.id] }) > 0;
  const hasChanged = inQueue !== undefined && inQueue.rowVersion !== expense.rowVersion && !isLoading && !decide.isPending;

  // After a conflict load the latest data; the queue too, because the warnings may have changed
  const refresh = () => {
    decide.reset();
    for (const key of [['expense', expense.id], ['expenses'], ['approvals']]) void queryClient.invalidateQueries({ queryKey: key });
  };

  // Both need words (the server checks them again)
  function decideWithWords(decision: 'reject' | 'ask') {
    const length = comment.trim().length;
    if (length < 5 || length > 300) {
      setCommentError(decision === 'ask' ? t('Write the question, 5 to 300 characters.') : t('Write what to correct, 5 to 300 characters.'));
      document.getElementById('comment')?.focus(); // the browser also scrolls to the field
      return;
    }
    setCommentError(null);
    decide.mutate(decision);
  }

  return (
    <article className="decision" aria-label={t('Expense #{{id}}', { id: expense.id })}>
      <div className="decision-doc">
        {expense.trip ? <PerDiemSlip trip={expense.trip} /> : <Documents receipts={expense.receipts} canOpen={expense.permissions.canViewReceipts} />}
      </div>

      <div className="sheet decision-sheet">
        <ExpenseFacts expense={expense} />
        <Talk expense={expense} />
        {/* Warnings do not block the approval: the person decides */}
        <WarningList warnings={inQueue?.warnings ?? []} />
        {expense.approvals.length > 0 && <ExpenseHistory expense={expense} />}

        {decide.isError && (
          <Notice kind="danger" title={t('The decision was not saved')}>
            {errorMessage(decide.error)}{' '}
            {decide.error instanceof ApiError && decide.error.status === 409 && (
              <button type="button" className="button button-second button-small" onClick={refresh}>
                {t('Refresh')}
              </button>
            )}
          </Notice>
        )}

        {canDecide ? (
          <div className="decision-foot">
            <div className="field">
              <label htmlFor="comment" className="field-label">
                {t('Comment')}
              </label>
              <textarea
                id="comment"
                className="input"
                rows={2}
                maxLength={300}
                placeholder={t('Needed when you ask or reject')}
                aria-describedby={commentError ? 'comment-error' : undefined}
                aria-invalid={commentError !== null}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              {commentError && (
                <p id="comment-error" className="field-error" role="alert">
                  {commentError}
                </p>
              )}
            </div>
            {hasChanged ? (
              // In place of the buttons: the server would refuse a decision about the earlier version anyway
              <div className="decision-changed" role="status">
                <p>
                  <strong>{t('This expense has just been changed.')}</strong> {t('You still see the earlier version.')}
                </p>
                <button type="button" className="button button-main button-large" onClick={refresh}>
                  {t('Show the new one')}
                </button>
              </div>
            ) : (
              <div className="decision-actions" role="group" aria-label={t('Decision')}>
                <button type="button" className="button button-danger button-large" disabled={decide.isPending} onClick={() => decideWithWords('reject')}>
                  {t('Reject')}
                </button>
                <button type="button" className="button button-second button-large" disabled={decide.isPending} onClick={() => decideWithWords('ask')}>
                  {t('Ask')}
                </button>
                <button type="button" className="button button-main button-large" disabled={!hasProof || decide.isPending} onClick={() => decide.mutate('approve')}>
                  {t('Approve')}
                </button>
              </div>
            )}
          </div>
        ) : (
          // The exact reason: their own expense, already decided, or not from their team
          <Notice kind="warning">
            {expense.employeeId === personId
              ? t('You cannot approve your own expense. Your manager does that.')
              : expense.status !== 'Submitted'
                ? t('This expense has already been decided.')
                : t("Another employee's manager approves this expense.")}
          </Notice>
        )}
      </div>
    </article>
  );
}
