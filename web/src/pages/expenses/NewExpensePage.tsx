import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { uploadReceipt } from '../../api/files.ts';
import { expenseFormLookupsQuery } from '../../api/queries.ts';
import type { ExpenseFormLookups } from '../../api/types.ts';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { FileDrop } from '../../components/FileDrop.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { emptyExpenseForm, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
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
      <PageHeader title={t('New expense')} subtitle={t('Fields marked * are required.')} />
      <ExpenseForm
        defaultValues={emptyExpenseForm(today)}
        vendors={lookups.vendors}
        projects={lookups.projects}
        today={today}
        hireDate={lookups.hireDate}
        originalDate={null}
        submitLabel={t('Submit')}
        cancelTo="/expenses"
        onSubmit={(request) => create.mutateAsync(request)}
        note={<FilePicker files={files} onChange={setFiles} />}
      />
    </>
  );
}

const MAX_FILES = 5;

/** Choosing documents (JPG, PNG, PDF up to 5 MB, at most 5). The server has the last word on type and size. */
function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const { t } = useTranslation();
  return (
    <div>
      <FileDrop
        id="receipt-files"
        label={t('Documents (optional, but your manager cannot approve without them)')}
        hint={t('JPG, PNG or PDF, up to 5 MB each, at most {{maxFiles}} files.', { maxFiles: MAX_FILES })}
        multiple
        onFiles={(picked) => onChange([...files, ...picked].slice(0, MAX_FILES))}
      />
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className="file-name">{f.name}</span>
              <button type="button" className="button button-small button-second" aria-label={t('Remove {{name}}', { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                {t('Remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
