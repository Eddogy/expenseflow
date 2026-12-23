// Correcting an expense. rowVersion goes with it: if somebody has changed the expense in the meantime, the server answers 409.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import type { ExpenseDetails, ExpenseFormLookups } from '@/api/types';
import { uploadReceipt, type ReceiptPhoto } from '@/api/upload';
import { ExpenseForm } from '@/components/ExpenseForm';
import { useFeedback } from '@/components/Feedback';
import { expenseFormFromDetails, type ExpenseRequest } from '@/lib/expenseForm';
import { PageHeader } from '@/components/PageHeader';
import { StateMessage } from '@/components/StateMessage';
import { todayLt } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme';

export default function EditExpenseScreen() {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const expenseId = Number(id);
  // The same key as on the details screen, so the form opens from the cache at once.
  const expense = useQuery({
    queryKey: ['expenses', 'details', expenseId],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/{id}', { params: { path: { id: expenseId } } })),
    enabled: Number.isInteger(expenseId),
  });
  const lookups = useQuery({
    queryKey: ['lookups', 'expense-form'],
    queryFn: () => unwrap(api.GET('/api/v1/lookups/expense-form')),
  });

  if (expense.isPending || lookups.isPending) {
    return (
      <View style={common.screen}>
        <PageHeader title={t('Edit expense')} back={t('Expense #{{id}}', { id })} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </View>
    );
  }
  const failed = expense.error ?? lookups.error;
  if (failed) {
    const notFound = failed instanceof ApiError && failed.status === 404;
    return (
      <View style={common.screen}>
        <PageHeader title={t('Edit expense')} back={t('Expense #{{id}}', { id })} />
        <View style={styles.center}>
        <StateMessage
          icon={isNetworkError(failed) ? 'cloud-offline-outline' : 'alert-circle-outline'}
          title={notFound ? t('Expense not found') : isNetworkError(failed) ? t('No connection') : t('Could not load the expense')}
          text={notFound ? t('It was deleted or does not belong to you.') : errorMessage(failed)}
          onRetry={notFound ? undefined : () => void Promise.all([expense.refetch(), lookups.refetch()])}
        />
        </View>
      </View>
    );
  }
  if (!expense.data || !lookups.data) return null;
  return <EditExpense expense={expense.data} lookups={lookups.data} />;
}

function EditExpense({ expense, lookups }: { expense: ExpenseDetails; lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const { common, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);
  const rejected = expense.status === 'Rejected';

  // The server decides who may edit: an approved or paid expense cannot be changed.
  if (!expense.permissions.canEdit) {
    return (
 <View style={common.screen}>
        <PageHeader title={t('Edit expense')} back={t('Expense #{{id}}', { id: expense.id })} />
        <View style={styles.center}>
        <StateMessage icon="lock-closed-outline" title={t('It can no longer be edited')} text={t('This expense is already approved or paid.')} />
        </View>
      </View>
    );
  }

  if (expense.trip) {
    return (
      <View style={common.screen}>
        <PageHeader title={t('Edit expense')} back={t('Expense #{{id}}', { id: expense.id })} />
        <View style={styles.center}>
          <StateMessage icon="calendar-outline" title={t('Per diem')} text={t('The dates of a trip are corrected on the website.')} />
        </View>
      </View>
    );
  }

  // A vendor or project that is no longer active stays in the list if this expense already uses it.
  const { vendorId } = expense;
  const formLookups: ExpenseFormLookups = {
    ...lookups,
    vendors: vendorId === null || lookups.vendors.some((v) => v.id === vendorId)
      ? lookups.vendors
      : [...lookups.vendors, { id: vendorId, name: expense.vendorName, vatCode: expense.vendorVatCode, category: expense.category }],
    projects: lookups.projects.some((p) => p.id === expense.projectId)
      ? lookups.projects
      : [...lookups.projects, { id: expense.projectId, code: expense.projectCode, name: expense.projectName, startDate: '2000-01-01', endDate: null }],
  };
  const rejection = rejected ? [...expense.approvals].reverse().find((a) => a.decision === 'Rejected') : undefined;

  async function save(request: ExpenseRequest, photo: ReceiptPhoto | null) {
    await unwrap(
      api.PUT('/api/v1/expenses/{id}', {
        params: { path: { id: expense.id } },
        body: { expense: request, rowVersion: expense.rowVersion },
      }),
    );
    // The data is already saved. If the photo fails to upload, we say so, but do not save the changes again.
    let receiptProblem = '';
    if (photo) {
      try {
        await uploadReceipt(expense.id, photo);
      } catch (e) {
        receiptProblem = t('Could not upload the photo: {{e}}', { e: errorMessage(e) });
      }
    }
    // The details, the list and the summary are out of date (the status may have changed from "Rejected" to "Submitted").
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
    ]);
    toast(
      (rejected ? t('Expense #{{id}} is corrected and submitted to your manager again.', { id: expense.id }) : t('Changes saved.')) + (receiptProblem && ` ${receiptProblem}`),
      receiptProblem ? 'danger' : 'success',
    );
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/expenses/[id]', params: { id: String(expense.id) } });
  }

  return (
    <>
      <ExpenseForm
        title={t('Edit expense #{{id}}', { id: expense.id })}
        back={t('Expense #{{id}}', { id: expense.id })}
        lookups={formLookups}
        defaultValues={expenseFormFromDetails(expense)}
        today={today}
        originalDate={expense.expenseDate}
        existingReceipts={expense.receipts.length}
        submitTitle={rejected ? t('Save and submit again') : t('Save')}
        onSubmit={save}
        subtitle={rejected ? (rejection?.comment ? t('Your manager rejected it: "{{comment}}"', { comment: rejection.comment }) : t('Your manager rejected it without a comment.')) : undefined}
        header={
          rejected && <Text style={type.meta}>{t('After saving, the expense goes back to your manager. The earlier rejection stays in the history.')}</Text>
        }
      />
    </>
  );
}

const useStyles = makeStyles(() => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
