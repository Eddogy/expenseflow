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

// ============================================================================
// ExpenseDetailsPage.tsx – vienos išlaidos peržiūra (P6). Adresas /expenses/:id, pvz., /expenses/63.
// Kaip puslapis žino, kurią išlaidą rodyti: iš adreso. :id App.tsx maršrute yra „tuščia vieta“, kurią užpildo
// tai, kas parašyta adreso juostoje; useIdParam() ją perskaito ir paverčia skaičiumi.
// Duomenis ir TEISES (ką šis žmogus gali daryti su šia išlaida) atsiunčia serveris: GET /api/v1/expenses/{id}.
// Svetima išlaida serveris laiko „nerasta“ (404), todėl numerių spėliojimas nieko neatskleidžia.
// ============================================================================
export function ExpenseDetailsPage() {
  const id = useIdParam();
  // Netinkamas adresas (/expenses/abc) – tas pats „nerasta“ puslapis, kaip ir neegzistuojanti išlaida
  if (id === null) return <NotFoundPage />;
  return <LoadedExpense id={id} />;
}

function LoadedExpense({ id }: { id: number }) {
  const query = useQuery(expenseQuery(id));
  if (query.isPending) return <Loading />;
  if (query.isError) {
    // 404 (nėra tokios arba svetima išlaida) – „nerasta“; kitos klaidos – su mygtuku „Bandyti dar kartą“
    return 'status' in query.error && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <ExpenseDetailsView expense={query.data} />;
}

function ExpenseDetailsView({ expense }: { expense: ExpenseDetailsDto }) {
  const isOwn = expense.employeeId === usePersonId(); // savo išlaidoje eilutės „Darbuotojas“ nereikia
  const role = useRole();
  // „Atgal“ veda ten, iš kur atėjai (pvz., į „Visos išlaidos“ su tais pačiais filtrais). Atėjus tiesiai per adresą –
  // į tą sąrašą, iš kurio šis žmogus šią išlaidą paprastai mato: savo – „Mano išlaidos“, vadovui – tvirtinimo eilė,
  // buhalteriui ir administratoriui – „Visos išlaidos“ (anksčiau visada būdavo „Mano išlaidos“, net ir svetimai išlaidai).
  const otherList = role === 'Vadovas' ? { to: '/approvals', label: 'Tvirtinimo eilė' } : { to: '/all-expenses', label: 'Visos išlaidos' };
  const back = readBackTarget(useLocation().state, isOwn ? { to: '/expenses', label: 'Mano išlaidos' } : otherList);

  // Mygtukus nusprendžia SERVERIS (expense.permissions): jis žino ir vaidmenį, ir būseną, ir ar tai mano išlaida.
  // Svetainė jų pati neskaičiuoja – tik rodo. Tikrą teisę kiekvienam veiksmui vis tiek tikrina serveris (R1, R2, R7, R10).
  const { canEdit, canDelete, canApprove, canPay } = expense.permissions;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Po trynimo išlaidų sąrašai ir peržiūra pasenę – atsisiunčiami iš naujo
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);

  // Išlaidos trynimas (DELETE): serveris kartu pašalina ir dokumentų failus; patvirtintos ar apmokėtos trinti neleidžia (R19)
  const removeExpense = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: expense.id } } })),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['expense', expense.id] });
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void navigate('/expenses', { state: { flash: `Išlaida #${expense.id} ištrinta.` } });
    },
  });

  // Dokumento pašalinimas
  const removeReceipt = useMutation({
    mutationFn: (receiptId: number) => ensureOk(api.DELETE('/api/v1/receipts/{id}', { params: { path: { id: receiptId } } })),
    onSuccess: refresh,
  });

  return (
    <>
      {/* Kelias atgal virš antraštės. aria-hidden – rodyklė dekoratyvi, skaitytuvas skaito tik puslapio pavadinimą */}
      <Link to={back.to} className="back-link">
        <span aria-hidden="true">←</span> {back.label}
      </Link>

      <PageHeader
        title={`Išlaida #${expense.id}`}
        actions={
          <>
            {/* && = „jei kairė pusė tiesa – parodyk dešinę“. Todėl mygtukas atsiranda tik kai sąlyga teisinga. */}
            {canApprove && (
              <Link to={`/approvals/${expense.id}`} className="btn btn-primary">
                Tvirtinti arba atmesti
              </Link>
            )}
            {/* Apmokėti galima čia pat – nereikia eiti į „Apmokėjimus“ ir ieškoti šios išlaidos sąraše */}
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

      {/* Visa išlaida – vienas vaizdas (ExpenseParts.tsx): duomenys, dokumentas ir eiga, be pasikartojimų.
          Atmestos išlaidos priežastis – eigoje prie „Atmesta“, o kitas žingsnis paaiškina, ką daryti. */}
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
