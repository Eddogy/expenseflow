import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { uploadReceipt } from '../../api/files.ts';
import { expenseFormLookupsQuery } from '../../api/queries.ts';
import type { ExpenseFormLookups } from '../../api/types.ts';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseKind } from '../../features/expenses/ExpenseKind.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { FilePicker } from '../../features/expenses/FilePicker.tsx';
import { emptyExpenseForm, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
import { SampleReceipts } from '../../demo/index.ts';
import { todayLt } from '../../lib/dates.ts';

// A new expense. The lists have only active vendors and projects; the server checks all the rules
// (400 – a field, 409 – a duplicate). Documents are uploaded one by one after the expense has been created.
export function NewExpensePage() {
  const { t } = useTranslation();
  const lookups = useQuery(expenseFormLookupsQuery());
  if (lookups.isPending) return <><PageHeader title={t('New expense')} /><Loading /></>;
  if (lookups.isError) return <><PageHeader title={t('New expense')} /><ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} /></>;
  return <NewExpenseForm lookups={lookups.data} />;
}

function NewExpenseForm({ lookups }: { lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = todayLt();
  // The documents wait until the expense is created (its Id is needed)
  const [files, setFiles] = useState<File[]>([]);
  const [start, setStart] = useState(() => ({ version: 0, values: emptyExpenseForm(today) })); // the demonstration can fill it in

  const create = useMutation({
    mutationFn: async (body: ExpenseRequest) => {
      const created = await unwrap(api.POST('/api/v1/expenses', { body }));
      // If a file is refused, the expense is not cancelled: we say which file and why
      const failed: string[] = [];
      for (const file of files) {
        try {
          await uploadReceipt(created.id, file);
        } catch (error) {
          failed.push(`${file.name}: ${errorMessage(error)}`);
        }
      }
      return { created, failed };
    },
    onSuccess: async ({ created, failed }) => {
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      // Without a document the manager cannot approve it, so we remind about it
      const flash =
        failed.length > 0
          ? t('Expense #{{id}} is submitted, but these files could not be uploaded: {{value}}', { id: created.id, value: failed.join('; ') })
          : files.length === 0
            ? t('Expense #{{id}} is submitted. Add a document: without it your manager cannot approve the expense.', { id: created.id })
            : t('Expense #{{id}} is submitted to your manager.', { id: created.id });
      void navigate(`/expenses/${created.id}`, { state: { flash } });
    },
  });

  return (
    <>
      <PageHeader title={t('New expense')} actions={<ExpenseKind />} />
      {/* The document on the left, the form on the right: the amount and the number are copied while looking at it */}
      <div className="expense expense-edit">
        <div className="expense-doc">
          {SampleReceipts && files.length === 0 && (
            <Suspense>
              <SampleReceipts
                projectId={lookups.projects[0]?.id}
                onPick={(file, values) => {
                  setFiles([file]);
                  setStart(({ version }) => ({ version: version + 1, values }));
                }}
              />
            </Suspense>
          )}
          <FilePicker files={files} onChange={setFiles} />
        </div>
        <ExpenseForm
          key={start.version}
          defaultValues={start.values}
          vendors={lookups.vendors}
          projects={lookups.projects}
          company={lookups.company}
          today={today}
          hireDate={lookups.hireDate}
          originalDate={null}
          submitLabel={t('Submit')}
          cancelTo="/expenses"
          onSubmit={(request) => create.mutateAsync(request)}
        />
      </div>
    </>
  );
}
