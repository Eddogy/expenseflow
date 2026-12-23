// A new expense: first the expense is created, then the photo of the receipt is uploaded (if there is one).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import type { ExpenseFormLookups } from '@/api/types';
import { uploadReceipt, type ReceiptPhoto } from '@/api/upload';
import { ExpenseForm } from '@/components/ExpenseForm';
import { useFeedback } from '@/components/Feedback';
import { emptyExpenseForm, type ExpenseRequest } from '@/lib/expenseForm';
import { StateMessage } from '@/components/StateMessage';
import { formatMoney, todayLt } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme';

export default function NewExpenseScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const lookups = useQuery({
    queryKey: ['lookups', 'expense-form'],
    queryFn: () => unwrap(api.GET('/api/v1/lookups/expense-form')),
  });

  if (lookups.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (lookups.isError) {
    return (
      <View style={styles.center}>
        <StateMessage
          icon="alert-circle-outline"
          title={t('Could not load the form')}
          text={errorMessage(lookups.error)}
          onRetry={() => void lookups.refetch()}
        />
      </View>
    );
  }
  return <NewExpense lookups={lookups.data} />;
}

function NewExpense({ lookups }: { lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);

  /** Opened from a link, there may be no previous screen; then go back to the list. */
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function create(request: ExpenseRequest, photo: ReceiptPhoto | null) {
    const created = await unwrap(api.POST('/api/v1/expenses', { body: request }));
    // The expense already exists. If the photo fails to upload, we say so, but do not create the expense again.
    let receiptProblem: string | null = null;
    if (photo) {
      try {
        await uploadReceipt(created.id, photo);
      } catch (e) {
        receiptProblem = t('The expense is submitted, but the receipt could not be uploaded: {{e}} Add it by editing the expense.', { e: errorMessage(e) });
      }
    }
    // `refetchType: 'all'`, because the home screen is covered and its queries are inactive.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
    ]);
    toast(receiptProblem ?? t('Expense #{{id}} ({{amount}}) is submitted to your manager.', { id: created.id, amount: formatMoney(created.amount) }), receiptProblem ? 'danger' : 'success');
    goBack();
  }

  return (
    <ExpenseForm title={t('New expense')} back={t('My expenses')} lookups={lookups} defaultValues={emptyExpenseForm(today)} today={today} submitTitle={t('Submit expense')} onSubmit={create} />
  );
}

const useStyles = makeStyles((t) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.bg },
}));
