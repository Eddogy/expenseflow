import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { expenseFormLookupsQuery, expenseQuery, tripFormQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto, PerDiem, ProjectOption, TripRequest } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Documents } from '../../features/expenses/Documents.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { MAX_FILES } from '../../features/expenses/FilePicker.tsx';
import { ReceiptUploader } from '../../features/expenses/ReceiptUploader.tsx';
import { expenseFormFromDetails, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
import { TripForm } from '../../features/trips/TripForm.tsx';
import { tripFormFrom } from '../../features/trips/tripFormValues.ts';
import { todayLt } from '../../lib/dates.ts';
import { useIdParam } from '../../lib/params.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// Only the author can correct an expense while it is "Submitted" or "Rejected". The version they saw is sent too:
// if somebody has changed the expense in the meantime, the server answers 409.
export function EditExpensePage() {
  const id = useIdParam();
  if (id === null) return <NotFoundPage />;
  return <LoadedEdit id={id} />;
}

function LoadedEdit({ id }: { id: number }) {
  const expense = useQuery(expenseQuery(id));
  if (expense.isPending) return <Loading />;
  if (expense.isError) {
    // 404 – there is no such expense, or it is somebody else's
    return 'status' in expense.error && expense.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={expense.error} onRetry={() => void expense.refetch()} />;
  }
  return <EditView expense={expense.data} />;
}

function EditView({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const back = `/expenses/${expense.id}`;
  // The server decides who may edit: an approved or paid expense cannot be changed
  if (!expense.permissions.canEdit) {
    return (
      <>
        <PageHeader title={t('Expense #{{id}}', { id: expense.id })} />
        <Empty>
          {t('This expense cannot be edited.')} <Link to={back}>{t('Back to the expense')}</Link>
        </Empty>
      </>
    );
  }

  return (
    <>
      <BackLink to={back}>{t('Expense #{{id}}', { id: expense.id })}</BackLink>
      <PageHeader title={t('Edit expense #{{id}}', { id: expense.id })} />
      {expense.trip ? <EditTrip expense={expense} trip={expense.trip} /> : <EditPurchase expense={expense} />}
    </>
  );
}

function EditPurchase({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const [today] = useState(todayLt);
  const lookups = useQuery(expenseFormLookupsQuery());
  const saved = useSaved(expense.id);
  const save = useMutation({
    mutationFn: (request: ExpenseRequest) =>
      unwrap(api.PUT('/api/v1/expenses/{id}', { params: { path: { id: expense.id } }, body: { expense: request, rowVersion: expense.rowVersion } })),
    onSuccess: saved,
  });
  if (lookups.isPending) return <Loading />;
  if (lookups.isError) return <ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} />;

  // A vendor that is no longer active stays in the list if this expense already uses it
  const { vendors } = lookups.data;
  const { vendorId } = expense;
  const withCurrent =
    vendorId === null || vendors.some((v) => v.id === vendorId)
      ? vendors
      : [...vendors, { id: vendorId, name: expense.vendorName, vatCode: expense.vendorVatCode, category: expense.category }];

  return (
    <div className="expense expense-edit">
      <div className="expense-doc">
        <Documents receipts={expense.receipts} canOpen />
        {expense.receipts.length < MAX_FILES && <ReceiptUploader expenseId={expense.id} />}
      </div>
      <ExpenseForm
        defaultValues={expenseFormFromDetails(expense)}
        expenseId={expense.id}
        vendors={withCurrent}
        projects={withCurrentProject(lookups.data.projects, expense)}
        company={lookups.data.company}
        today={today}
        hireDate={lookups.data.hireDate}
        originalDate={expense.expenseDate}
        submitLabel={expense.status === 'Rejected' ? t('Save and submit again') : t('Save')}
        cancelTo={`/expenses/${expense.id}`}
        onSubmit={(request) => save.mutateAsync(request)}
        note={
          expense.status === 'Rejected' && (
            <p className="field-hint">{t('After saving, the expense is submitted to your manager again. The earlier rejection stays in the history.')}</p>
          )
        }
      />
    </div>
  );
}

function EditTrip({ expense, trip }: { expense: ExpenseDetailsDto; trip: PerDiem }) {
  const { t } = useTranslation();
  const [today] = useState(todayLt);
  const lookups = useQuery(tripFormQuery());
  const saved = useSaved(expense.id);
  const save = useMutation({
    mutationFn: (request: TripRequest) => unwrap(api.PUT('/api/v1/trips/{id}', { params: { path: { id: expense.id } }, body: { trip: request, rowVersion: expense.rowVersion } })),
    onSuccess: saved,
  });
  if (lookups.isPending) return <Loading />;
  if (lookups.isError) return <ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} />;
  return (
    <TripForm
      defaultValues={tripFormFrom(trip, expense.projectId, expense.description)}
      lookups={{ ...lookups.data, projects: withCurrentProject(lookups.data.projects, expense) }}
      today={today}
      originalDate={expense.expenseDate}
      submitLabel={expense.status === 'Rejected' ? t('Save and submit again') : t('Save')}
      cancelTo={`/expenses/${expense.id}`}
      onSubmit={(request) => save.mutateAsync(request)}
    />
  );
}

/** What happens after saving is the same for both forms. */
function useSaved(id: number) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);
    void navigate(`/expenses/${id}`, { state: { flash: t('Changes saved.') } });
  };
}

/** A project that is no longer active stays in the list if this expense already uses it. */
function withCurrentProject(projects: readonly ProjectOption[], e: ExpenseDetailsDto): ProjectOption[] {
  return projects.some((p) => p.id === e.projectId)
    ? [...projects]
    : [...projects, { id: e.projectId, code: e.projectCode, name: e.projectName, startDate: '2000-01-01', endDate: null }];
}
