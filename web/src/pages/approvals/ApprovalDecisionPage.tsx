import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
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

// P9: vadovo sprendimas. Siunčiame matytą rowVersion – jei išlaidą pakeitė kitas, serveris grąžina 409 (R17).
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
  // Įspėjimus apskaičiavo serveris eilės užklausoje; jei išlaidos eilėje nėra – spręsti negalima
  const inQueue = queue.data.find((q) => q.id === id);
  return <DecisionView expense={expense.data} warnings={inQueue?.warnings ?? []} canDecide={inQueue !== undefined && expense.data.permissions.canApprove} />;
}

function DecisionView({ expense, warnings, canDecide }: { expense: ExpenseDetailsDto; warnings: readonly { code: string; message: string }[]; canDecide: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const personId = usePersonId(); // savo išlaidos tvirtinti negalima (R11)
  const [comment, setComment] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const hasReceipt = expense.receipts.length > 0;

  // Po konflikto (409) atsisiunčiame naujausius duomenis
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
      // Eilės neatnaujiname: išlaida joje sklandžiai išnyksta ({ leaving }), o eilė atsinaujina po animacijos
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);
      void navigate('/approvals', { state: { flash: decision === 'approve' ? `Išlaida #${expense.id} patvirtinta.` : `Išlaida #${expense.id} atmesta.`, leaving: expense.id } });
    },
  });

  function reject() {
    // R4: atmetant komentaras privalomas (serveris tikrina dar kartą)
    const length = comment.trim().length;
    if (length < 5 || length > 300) {
      setCommentError('Atmetimo priežastis – nuo 5 iki 300 ženklų.');
      // Laukas gali būti už ekrano – perkėlus žymeklį naršyklė pati jį atslenka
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
        <span aria-hidden="true">←</span> Tvirtinimo eilė
      </Link>

      {/* Kas ir kiek – sprendimo juostoje apačioje, todėl paantraštės nereikia */}
      <PageHeader title={`Sprendimas dėl išlaidos #${expense.id}`} />

      {/* Įspėjimai netrukdo tvirtinti – sprendžia žmogus */}
      <WarningList warnings={warnings} />

      {/* Tas pats vaizdas kaip darbuotojo puslapyje; komentaras – dar vienas skyrius po dokumentu */}
      <ExpenseOverview
        expense={expense}
        isOwn={false}
        canOpenReceipts={expense.permissions.canViewReceipts}
      >
        {canDecide && (
          <section className="decision" aria-labelledby="decision-title">
            <h2 id="decision-title">Jūsų sprendimas</h2>
            {decide.isError && (
              <Notice kind="danger" title="Sprendimas neišsaugotas">
                {errorMessage(decide.error)}
                {/* 409: išlaidą ką tik pakeitė kitas – reikia naujausių duomenų */}
                {conflict && (
                  <>
                    {' '}
                    <button type="button" className="btn btn-ghost" onClick={() => { decide.reset(); void refresh(); }}>
                      Atnaujinti
                    </button>
                  </>
                )}
              </Notice>
            )}

            <div className="field">
              <label htmlFor="comment" className="field-label">
                Komentaras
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
              {/* Paaiškinimas – tik kol nėra klaidos, nes ji sako tą patį */}
              {!commentError && (
                <p id="comment-hint" className="field-hint">
                  Atmetant komentaras privalomas (5–300 ženklų), kad darbuotojas žinotų, ką taisyti. Tvirtinant jo rašyti nebūtina.
                </p>
              )}
            </div>
          </section>
        )}
      </ExpenseOverview>

      {canDecide ? (
        <>
          {/* Juosta prilimpa apačioje, kad mygtukai būtų matomi neslinkus; be dokumento tvirtinti negalima (R3) */}
          <div className="action-bar" role="group" aria-label="Sprendimas">
            <p className="action-bar-summary">
              <b>#{expense.id}</b> {expense.employeeName} – {formatMoney(expense.amount)}
              {!hasReceipt && <span className="text-danger">Be dokumento patvirtinti negalima</span>}
            </p>
            {/* „Atšaukti“ – tylus mygtukas: tai ne sprendimas, o pasitraukimas */}
            <Link to="/approvals" className="btn btn-quiet">
              Atšaukti
            </Link>
            {/* Tie patys ženklai kaip būsenose */}
            <button type="button" className="btn btn-danger" disabled={decide.isPending} onClick={reject}>
              <Icon name="close" />
              Atmesti
            </button>
            <button type="button" className="btn btn-primary" disabled={!hasReceipt || decide.isPending} onClick={() => decide.mutate('approve')}>
              <Icon name="approve" />
              Patvirtinti
            </button>
          </div>
        </>
      ) : (
        // Tiksli priežastis: savo išlaida (R11), jau nuspręsta arba ne jo pavaldinys
        <Notice kind="warning">
          {expense.employeeId === personId
            ? 'Savo išlaidos tvirtinti negalite – ją tvirtina jūsų vadovas.'
            : expense.status !== 'Pateikta'
              ? 'Dėl šios išlaidos jau nuspręsta.'
              : 'Šią išlaidą tvirtina kito darbuotojo vadovas.'}
        </Notice>
      )}
    </>
  );
}
