import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { usePersonId, useRole } from '../../auth/useAuth.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { expenseQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { MAX_FILES } from '../../features/expenses/FilePicker.tsx';
import { ReceiptUploader } from '../../features/expenses/ReceiptUploader.tsx';
import { PayByHand } from '../../features/payments/PayByHand.tsx';
import { PayNowButton } from '../../features/payments/PayNowButton.tsx';
import { SendBack } from '../../features/payments/SendBack.tsx';
import { Documents } from '../../features/expenses/Documents.tsx';
import { ExpenseFacts, ExpenseHistory } from '../../features/expenses/ExpenseParts.tsx';
import { ManagerQuestion } from '../../features/expenses/ManagerQuestion.tsx';
import { SheetDownload } from '../../features/expenses/SheetDownload.tsx';
import { PerDiemSlip } from '../../features/trips/PerDiemSlip.tsx';
import { readBackTarget } from '../../lib/backTarget.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One expense. The server sends the data and the allowed actions; somebody else's expense is a 404.
export function ExpenseDetailsPage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedExpense id={id} />;
}

function LoadedExpense({ id }: { id: number }) {
  const query = useQuery(expenseQuery(id));
  if (query.isPending) return <Loading />;
  if (query.isError) {
    // 404 is "not found"; other errors have a "Try again" button
    return 'status' in query.error && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <ExpenseDetailsView expense={query.data} />;
}

function ExpenseDetailsView({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const isOwn = expense.employeeId === usePersonId(); // my own expense does not need the "Employee" line
  const role = useRole();
  // "Back" leads to where the user came from; without that, to the list of their role
  const otherList = role === 'Manager' ? { to: '/approvals', label: t('Approvals') } : { to: '/all-expenses', label: t('All expenses') };
  const back = readBackTarget(useLocation().state, isOwn ? { to: '/expenses', label: t('My expenses') } : otherList);

  // The buttons follow expense.permissions from the server, and it still checks the right for every action
  const { canEdit, canDelete, canApprove, canAnswer, canPay, canSendBack, canViewReceipts } = expense.permissions;
  const lastRejection = expense.approvals
    .filter((a) => a.decision === 'Rejected')
    .sort((a, b) => a.decidedAt.localeCompare(b.decidedAt))
    .pop();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);

  // The server removes the document files too; it does not let anyone delete approved or paid expenses
  const removeExpense = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: expense.id } } })),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['expense', expense.id] });
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void navigate('/expenses', { state: { flash: t('Expense #{{id}} deleted.', { id: expense.id }) } });
    },
  });

  const removeReceipt = useMutation({
    mutationFn: (receiptId: number) => ensureOk(api.DELETE('/api/v1/receipts/{id}', { params: { path: { id: receiptId } } })),
    onSuccess: refresh,
  });

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>

      <PageHeader
        title={t('Expense #{{id}}', { id: expense.id })}
        actions={
          <>
            {canApprove && (
              <Link to={`/approvals/${expense.id}`} className="button button-main">
                {t('Approve or reject')}
              </Link>
            )}
            {/* It can be paid right here, without looking for it in the list */}
            {canPay && <PayNowButton expense={expense} />}
            {expense.openPaymentOrderId !== null && (
              <Link to={`/payments/orders/${expense.openPaymentOrderId}`} className="button button-second">
                {t('Payment order')}
              </Link>
            )}
            {canEdit && (
              <Link to={`/expenses/${expense.id}/edit`} className="button button-second">
                {t('Edit')}
              </Link>
            )}
            {canDelete && (
              <ConfirmButton
                label={t('Delete')}
                question={t('Delete expense #{{id}}? This cannot be undone.', { id: expense.id })}
                disabled={removeExpense.isPending}
                onConfirm={() => removeExpense.mutate()}
              />
            )}
          </>
        }
      />
      {(removeExpense.isError || removeReceipt.isError) && (
        <Notice kind="danger" title={t('The action failed')}>
          {errorMessage(removeExpense.error ?? removeReceipt.error)}
        </Notice>
      )}

      {/* What has to be answered or corrected is said first, not only in the history */}
      {canAnswer && <ManagerQuestion expense={expense} />}
      {isOwn && expense.status === 'Rejected' && lastRejection && (
        <Notice kind="warning" title={t('{{name}} returned this expense', { name: lastRejection.approverName })}>
          {lastRejection.comment}
        </Notice>
      )}

      {/* The document on the left, its data on the right, so the two can be compared */}
      <div className="expense">
        <section className="expense-doc" aria-label={t('Document')}>
          {expense.trip ? (
            <PerDiemSlip trip={expense.trip} />
          ) : (
            <>
              <Documents receipts={expense.receipts} canOpen={canViewReceipts} onDelete={canEdit ? (receiptId) => removeReceipt.mutate(receiptId) : undefined} />
              {canEdit && expense.receipts.length < MAX_FILES && <ReceiptUploader expenseId={expense.id} />}
            </>
          )}
        </section>
        <div className="sheet">
          <div className="sheet-status">
            <StatusBadge status={expense.status} />
          </div>
          <ExpenseFacts expense={expense} isOwn={isOwn} />
          {canPay && <PayByHand expense={expense} />}
          {canSendBack && <SendBack expense={expense} />}
          <h2>{t('Progress')}</h2>
          <ExpenseHistory expense={expense} canEdit={canEdit} />
          {canViewReceipts && <SheetDownload expenseId={expense.id} />}
        </div>
      </div>
    </>
  );
}
