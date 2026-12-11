import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { usePersonId, useRole } from '../../auth/useAuth.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { expenseQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ReceiptUploader } from '../../features/expenses/ReceiptUploader.tsx';
import { PayNowButton } from '../../features/payments/BankPayment.tsx';
import { ExpenseOverview } from '../../features/expenses/ExpenseParts.tsx';
import { readBackTarget } from '../../lib/backTarget.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// P6: vienos išlaidos peržiūra. Duomenis ir galimus veiksmus atsiunčia serveris; svetima išlaida – 404.
export function ExpenseDetailsPage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedExpense id={id} />;
}

function LoadedExpense({ id }: { id: number }) {
  const query = useQuery(expenseQuery(id));
  if (query.isPending) return <Loading />;
  if (query.isError) {
    // 404 – „nerasta“; kitos klaidos – su mygtuku „Bandyti dar kartą“
    return 'status' in query.error && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <ExpenseDetailsView expense={query.data} />;
}

function ExpenseDetailsView({ expense }: { expense: ExpenseDetailsDto }) {
  const isOwn = expense.employeeId === usePersonId(); // savo išlaidoje eilutės „Darbuotojas“ nereikia
  const role = useRole();
  // „Atgal“ – ten, iš kur atėjai; atėjus tiesiai – į sąrašą pagal vaidmenį
  const otherList = role === 'Vadovas' ? { to: '/approvals', label: 'Tvirtinimo eilė' } : { to: '/all-expenses', label: 'Visos išlaidos' };
  const back = readBackTarget(useLocation().state, isOwn ? { to: '/expenses', label: 'Mano išlaidos' } : otherList);

  // Mygtukus lemia serverio expense.permissions; teisę kiekvienam veiksmui vis tiek tikrina serveris
  const { canEdit, canDelete, canApprove, canPay } = expense.permissions;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);

  // Serveris pašalina ir dokumentų failus; patvirtintų ir apmokėtų trinti neleidžia (R19)
  const removeExpense = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: expense.id } } })),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['expense', expense.id] });
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void navigate('/expenses', { state: { flash: `Išlaida #${expense.id} ištrinta.` } });
    },
  });

  const removeReceipt = useMutation({
    mutationFn: (receiptId: number) => ensureOk(api.DELETE('/api/v1/receipts/{id}', { params: { path: { id: receiptId } } })),
    onSuccess: refresh,
  });

  return (
    <>
      <Link to={back.to} className="back-link">
        <span aria-hidden="true">←</span> {back.label}
      </Link>

      <PageHeader
        title={`Išlaida #${expense.id}`}
        actions={
          <>
            {canApprove && (
              <Link to={`/approvals/${expense.id}`} className="btn btn-primary">
                Tvirtinti arba atmesti
              </Link>
            )}
            {/* Apmokėti galima čia pat, neieškant sąraše */}
            {canPay && <PayNowButton expenseId={expense.id} rowVersion={expense.rowVersion} amount={expense.amount} employeeName={expense.employeeName} />}
            {canEdit && (
              <Link to={`/expenses/${expense.id}/edit`} className="btn btn-ghost">
                Taisyti
              </Link>
            )}
            {canDelete && (
              <ConfirmButton
                label="Ištrinti"
                question={`Ištrinti išlaidą #${expense.id}? Šio veiksmo atšaukti negalima.`}
                disabled={removeExpense.isPending}
                onConfirm={() => removeExpense.mutate()}
              />
            )}
          </>
        }
      />
      {(removeExpense.isError || removeReceipt.isError) && (
        <Notice kind="danger" title="Veiksmas nepavyko">
          {errorMessage(removeExpense.error ?? removeReceipt.error)}
        </Notice>
      )}

      <ExpenseOverview
        expense={expense}
        isOwn={isOwn}
        canEdit={canEdit}
        canOpenReceipts={expense.permissions.canViewReceipts}
        onDeleteReceipt={(receiptId) => removeReceipt.mutate(receiptId)}
        upload={canEdit && expense.receipts.length < 5 && <ReceiptUploader expenseId={expense.id} />}
      />
    </>
  );
}
