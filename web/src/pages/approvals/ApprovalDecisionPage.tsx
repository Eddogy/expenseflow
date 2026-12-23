import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, errorMessage } from '../../api/errors.ts';
import { approvalQueueQuery, expenseQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { usePersonId } from '../../auth/useAuth.ts';
import { WarningList } from '../../components/Badges.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseOverview } from '../../features/expenses/ExpenseParts.tsx';
import { formatMoney } from '../../lib/format.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// The manager's decision. We send the rowVersion the manager saw: if somebody has changed the expense, the server answers 409.
export function ApprovalDecisionPage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedDecision id={id} />;
}

function LoadedDecision({ id }: { id: number }) {
  const expense = useQuery(expenseQuery(id));
  const queue = useQuery(approvalQueueQuery());
  if (expense.isPending || queue.isPending) return <Loading />;
  if (expense.isError) {
    return 'status' in expense.error && expense.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={expense.error} onRetry={() => void expense.refetch()} />;
  }
  if (queue.isError) return <ErrorNotice error={queue.error} onRetry={() => void queue.refetch()} />;
  // The server calculated the warnings with the queue; if the expense is not in the queue, it cannot be decided
  const inQueue = queue.data.find((q) => q.id === id);
  return <DecisionView expense={expense.data} warnings={inQueue?.warnings ?? []} canDecide={inQueue !== undefined && expense.data.permissions.canApprove} />;
}

function DecisionView({ expense, warnings, canDecide }: { expense: ExpenseDetailsDto; warnings: readonly { code: string; message: string }[]; canDecide: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const personId = usePersonId(); // nobody can approve their own expense
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const hasReceipt = expense.receipts.length > 0;

  // After a conflict (409) load the latest data
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }),
      queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      queryClient.invalidateQueries({ queryKey: ['approvals'] }),
    ]);

  const decide = useMutation({
    mutationFn: (decision: 'approve' | 'reject') =>
      ensureOk(
        decision === 'approve'
          ? api.POST('/api/v1/approvals/{expenseId}/approve', { params: { path: { expenseId: expense.id } }, body: { comment: comment.trim() || null, rowVersion: expense.rowVersion } })
          : api.POST('/api/v1/approvals/{expenseId}/reject', { params: { path: { expenseId: expense.id } }, body: { comment: comment.trim(), rowVersion: expense.rowVersion } }),
      ),
    onSuccess: async (_data, decision) => {
      // The queue is not refreshed: the expense fades out of it ({ leaving }), and the queue refreshes after the animation
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
      void navigate('/approvals', { state: { flash: decision === 'approve' ? t('Expense #{{id}} approved.', { id: expense.id }) : t('Expense #{{id}} rejected.', { id: expense.id }), leaving: expense.id } });
    },
  });

  function reject() {
    // A rejection needs a comment (the server checks it again)
    const length = comment.trim().length;
    if (length < 5 || length > 300) {
      setCommentError(t('The reason must be 5 to 300 characters long.'));
      // The field may be off the screen: the browser scrolls to it when it gets the cursor
      document.getElementById('comment')?.focus();
      return;
    }
    setCommentError(null);
    decide.mutate('reject');
  }

  const conflict = decide.error instanceof ApiError && decide.error.status === 409;

  return (
    <>
      <Link to="/approvals" className="back-link">
        <span aria-hidden="true">←</span> {t('Approval queue')}
      </Link>

      {/* Who and how much is in the decision bar at the bottom, so no subtitle is needed */}
      <PageHeader title={t('Decision on expense #{{id}}', { id: expense.id })} />

      {/* Warnings do not block the approval: the person decides */}
      <WarningList warnings={warnings} />

      {/* The same view as on the employee's page; the comment is one more section after the document */}
      <ExpenseOverview
        expense={expense}
        isOwn={false}
        canOpenReceipts={expense.permissions.canViewReceipts}
      >
        {canDecide && (
          <section className="decision" aria-labelledby="decision-title">
            <h2 id="decision-title">{t('Your decision')}</h2>
            {decide.isError && (
              <Notice kind="danger" title={t('The decision was not saved')}>
                {errorMessage(decide.error)}
                {/* 409: somebody has just changed the expense, so the latest data is needed */}
                {conflict && (
                  <>
                    {' '}
                    <button type="button" className="button button-second" onClick={() => { decide.reset(); void refresh(); }}>
                      {t('Refresh')}
                    </button>
                  </>
                )}
              </Notice>
            )}

            <div className="field">
              <label htmlFor="comment" className="field-label">
                {t('Comment')}
              </label>
              <textarea
                id="comment"
                className="input"
                rows={3}
                maxLength={300}
                aria-describedby={commentError ? 'comment-error' : 'comment-hint'}
                aria-invalid={commentError !== null}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              {commentError && (
                <p id="comment-error" className="field-error" role="alert">
                  {commentError}
                </p>
              )}
              {/* The explanation is shown only while there is no error, because the error says the same */}
              {!commentError && (
                <p id="comment-hint" className="field-hint">
                  {t('Needed when rejecting (5–300 characters), so the employee knows what to correct. Optional when approving.')}
                </p>
              )}
            </div>
          </section>
        )}
      </ExpenseOverview>

      {canDecide ? (
        <>
          {/* The bar sticks to the bottom, so the buttons are visible without scrolling; without a document it cannot be approved */}
          <div className="action-bar" role="group" aria-label={t('Decision')}>
            <p className="action-bar-summary">
              <b>#{expense.id}</b> {expense.employeeName} – {formatMoney(expense.amount)}
              {!hasReceipt && <span className="text-danger">{t('It cannot be approved without a document')}</span>}
            </p>
            {/* "Cancel" is a quiet button: it is not a decision, it is stepping back */}
            <Link to="/approvals" className="button button-quiet">
              {t('Cancel')}
            </Link>
            {/* The same marks as in the statuses */}
            <button type="button" className="button button-danger" disabled={decide.isPending} onClick={reject}>
              <Icon name="close" />
              {t('Reject')}
            </button>
            <button type="button" className="button button-main" disabled={!hasReceipt || decide.isPending} onClick={() => decide.mutate('approve')}>
              <Icon name="approve" />
              {t('Approve')}
            </button>
          </div>
        </>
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
    </>
  );
}
