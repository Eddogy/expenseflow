import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { expenseFormLookupsQuery, expenseQuery } from '../../api/queries.ts';
import type { ExpenseDetailsDto, ExpenseFormLookups } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Documents } from '../../features/expenses/Documents.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { MAX_FILES } from '../../features/expenses/FilePicker.tsx';
import { ReceiptUploader } from '../../features/expenses/ReceiptUploader.tsx';
import { expenseFormFromDetails, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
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
  const lookups = useQuery(expenseFormLookupsQuery());
  if (expense.isPending || lookups.isPending) return <Loading />;
  if (expense.isError) {
    // 404 – there is no such expense, or it is somebody else's
    return 'status' in expense.error && expense.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={expense.error} onRetry={() => void expense.refetch()} />;
  }
  if (lookups.isError) return <ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} />;
  return <EditView expense={expense.data} lookups={lookups.data} />;
}

function EditView({ expense, lookups }: { expense: ExpenseDetailsDto; lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [today] = useState(todayLt);
  const back = `/expenses/${expense.id}`;

  const save = useMutation({
    mutationFn: (request: ExpenseRequest) =>
      unwrap(api.PUT('/api/v1/expenses/{id}', { params: { path: { id: expense.id } }, body: { expense: request, rowVersion: expense.rowVersion } })),
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expense.id] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);
      void navigate(back, { state: { flash: t('Changes saved.') } });
    },
  });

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

  // A vendor or project that is no longer active stays in the list if this expense already uses it
  const vendors = lookups.vendors.some((v) => v.id === expense.vendorId)
    ? lookups.vendors
    : [...lookups.vendors, { id: expense.vendorId, name: expense.vendorName, vatCode: expense.vendorVatCode, category: expense.category }];
  const projects = lookups.projects.some((p) => p.id === expense.projectId)
    ? lookups.projects
    : [...lookups.projects, { id: expense.projectId, code: expense.projectCode, name: expense.projectName, startDate: '2000-01-01', endDate: null }];

  return (
    <>
      <BackLink to={back}>{t('Expense #{{id}}', { id: expense.id })}</BackLink>
      <PageHeader title={t('Edit expense #{{id}}', { id: expense.id })} subtitle={t('Fields marked * are required.')} />
      <div className="expense expense-edit">
        <div className="expense-doc">
          <Documents receipts={expense.receipts} canOpen />
          {expense.receipts.length < MAX_FILES && <ReceiptUploader expenseId={expense.id} />}
        </div>
        <ExpenseForm
          defaultValues={expenseFormFromDetails(expense)}
          expenseId={expense.id}
          vendors={vendors}
          projects={projects}
          company={lookups.company}
          today={today}
          hireDate={lookups.hireDate}
          originalDate={expense.expenseDate}
          submitLabel={expense.status === 'Rejected' ? t('Save and submit again') : t('Save')}
          cancelTo={back}
          onSubmit={(request) => save.mutateAsync(request)}
          note={
            expense.status === 'Rejected' && (
              <p className="field-hint">{t('After saving, the expense is submitted to your manager again. The earlier rejection stays in the history.')}</p>
            )
          }
        />
      </div>
    </>
  );
}
