import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { expenseFormLookupsQuery, expenseQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto, ExpenseFormLookups } from '../../api/types.ts';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { expenseFormFromDetails, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
import { todayLt } from '../../lib/dates.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// ============================================================================
// EditExpensePage.tsx – „Išlaidos taisymas“ (P7, /expenses/:id/edit). R1: taisyti gali TIK autorius ir tik tol, kol
// išlaida „Pateikta“ arba „Atmesta“ (pataisius ji vėl keliauja vadovui). Teisę nusprendžia serveris (permissions.canEdit).
// Kartu su naujais duomenimis siunčiame ir įrašo versiją (rowVersion), kurią matėme atidarę formą: jei tuo tarpu kas nors
// išlaidą pakeitė, serveris atsako 409 ir niekas tyliai neperrašoma (R17).
// ============================================================================
export function EditExpensePage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedEdit id={id} />;
}

function LoadedEdit({ id }: { id: number }) {
  const expense = useQuery(expenseQuery(id));
  const lookups = useQuery(expenseFormLookupsQuery());
  if (expense.isPending || lookups.isPending) return <Loading />;
  if (expense.isError) {
    // 404 – nėra tokios arba svetima išlaida
    return 'status' in expense.error && expense.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={expense.error} onRetry={() => void expense.refetch()} />;
  }
  if (lookups.isError) return <ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} />;
  return <EditView expense={expense.data} lookups={lookups.data} />;
}

function EditView({ expense, lookups }: { expense: ExpenseDetailsDto; lookups: ExpenseFormLookups }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [today] = useState(todayLt);
  const back = `/expenses/${expense.id}`;

  const save = useMutation({
    mutationFn: (request: ExpenseRequest) =>
      unwrap(api.PUT('/api/v1/expenses/{id}', { params: { path: { id: expense.id } }, body: { expense: request, rowVersion: expense.rowVersion } })),
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);
      void navigate(back, { state: { flash: 'Pakeitimai išsaugoti.' } });
    },
  });

  // Teisę nusprendžia serveris: patvirtintos ar apmokėtos išlaidos taisyti negalima
  if (!expense.permissions.canEdit) {
    return (
      <>
        <PageHeader title={`Išlaida #${expense.id}`} />
        <Empty>
          Šios išlaidos taisyti negalima. <Link to={back}>Grįžti į išlaidą</Link>
        </Empty>
      </>
    );
  }

  // R16: neaktyvus pardavėjas ar projektas naujose išlaidose nesiūlomas, bet šioje išlaidoje jis jau yra – paliekame
  const vendors = lookups.vendors.some((v) => v.id === expense.vendorId)
    ? lookups.vendors
    : [...lookups.vendors, { id: expense.vendorId, name: expense.vendorName, vatCode: expense.vendorVatCode, category: expense.category }];
  const projects = lookups.projects.some((p) => p.id === expense.projectId)
    ? lookups.projects
    : [...lookups.projects, { id: expense.projectId, code: expense.projectCode, name: expense.projectName, startDate: '2000-01-01', endDate: null }];

  return (
    <>
      <Link to={back} className="back-link">
        <span aria-hidden="true">←</span> Išlaida #{expense.id}
      </Link>
      <PageHeader title={`Išlaidos #${expense.id} taisymas`} subtitle="Laukai, pažymėti *, privalomi." />
      <ExpenseForm
        defaultValues={expenseFormFromDetails(expense)}
        expenseId={expense.id}
        vendors={vendors}
        projects={projects}
        today={today}
        hireDate={lookups.hireDate}
        originalDate={expense.expenseDate}
        submitLabel={expense.status === 'Atmesta' ? 'Išsaugoti ir pateikti iš naujo' : 'Išsaugoti'}
        cancelTo={back}
        onSubmit={(request) => save.mutateAsync(request)}
        note={
          expense.status === 'Atmesta' && (
            <p className="field-hint">Išsaugojus išlaida vėl bus „Pateikta“ ir grįš vadovui; ankstesnis atmetimas liks istorijoje.</p>
          )
        }
      />
    </>
  );
}
