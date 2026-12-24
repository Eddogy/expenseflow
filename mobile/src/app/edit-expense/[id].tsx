// Correcting an expense. rowVersion goes with it: if somebody has changed the expense in the meantime, the server answers 409.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, unwrap } from '@/api/client';
import { expenseFormQuery, expenseQuery, refreshExpenses } from '@/api/queries';
import type { ExpenseDetails, ExpenseFormLookups, ExpenseRequest } from '@/api/types';
import { ExpenseFailed } from '@/components/ExpenseFailed';
import { ExpenseForm } from '@/components/ExpenseForm';
import { useFeedback } from '@/components/Feedback';
import { FormScreen } from '@/components/FormScreen';
import { Notice } from '@/components/Notice';
import { useGoBack } from '@/components/PageHeader';
import { StateMessage } from '@/components/StateMessage';
import { expenseFormFrom } from '@/lib/expenseForm';
import { lastRejection } from '@/lib/expenseHistory';
import { todayLt } from '@/lib/format';

export default function EditExpenseScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const expense = useQuery(expenseQuery(Number(id)));
  const lookups = useQuery(expenseFormQuery());
  const failed = expense.data && lookups.data ? null : (expense.error ?? lookups.error);

  if (expense.data && lookups.data && expense.data.permissions.canEdit) return <EditExpense expense={expense.data} lookups={lookups.data} />;
  return (
    <FormScreen title={t('Edit expense')} back={t('Expense #{{id}}', { id })}>
      {failed ? (
        <ExpenseFailed error={failed} onRetry={() => void Promise.all([expense.refetch(), lookups.refetch()])} />
      ) : (
        expense.data && !expense.data.permissions.canEdit && <StateMessage icon="lock" title={t('It can no longer be edited')} text={t('This expense is already approved or paid.')} />
      )}
    </FormScreen>
  );
}

function EditExpense({ expense, lookups }: { expense: ExpenseDetails; lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const goBack = useGoBack();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);
  // The first values: a refresh in the background must not change the version that the person is correcting
  const [rowVersion] = useState(expense.rowVersion);
  const rejection = lastRejection(expense);

  async function save(request: ExpenseRequest) {
    await unwrap(api.PUT('/api/v1/expenses/{id}', { params: { path: { id: expense.id } }, body: { expense: request, rowVersion } }));
    toast(rejection ? t('Expense #{{id}} is corrected and submitted to your manager again.', { id: expense.id }) : t('Changes saved.'));
    void refreshExpenses(client);
    goBack();
  }

  return (
    <ExpenseForm
      title={t('Edit expense #{{id}}', { id: expense.id })}
      back={t('Expense #{{id}}', { id: expense.id })}
      note={rejection && <Notice tone="warning" text={rejection.comment ? t('Your manager rejected it: "{{comment}}"', { comment: rejection.comment }) : t('Your manager rejected it without a comment.')} />}
      lookups={withCurrent(lookups, expense)}
      defaultValues={expenseFormFrom(expense)}
      today={today}
      expenseId={expense.id}
      originalDate={expense.expenseDate}
      submitTitle={rejection ? t('Save and submit again') : t('Save')}
      onSubmit={save}
    />
  );
}

/** A vendor or project that is no longer active stays in the lists if this expense already uses it. */
function withCurrent(lookups: ExpenseFormLookups, e: ExpenseDetails): ExpenseFormLookups {
  const { vendorId } = e;
  return {
    ...lookups,
    vendors:
      vendorId === null || lookups.vendors.some((v) => v.id === vendorId)
        ? lookups.vendors
        : [...lookups.vendors, { id: vendorId, name: e.vendorName, vatCode: e.vendorVatCode, category: e.category }],
    projects: lookups.projects.some((p) => p.id === e.projectId)
      ? lookups.projects
      : [...lookups.projects, { id: e.projectId, code: e.projectCode, name: e.projectName, startDate: '2000-01-01', endDate: null }],
  };
}
