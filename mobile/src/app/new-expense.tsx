// Nauja išlaida: sukuriama išlaida, tada įkeliama čekio nuotrauka (jei yra).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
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
          title="Nepavyko įkelti formos"
          text={errorMessage(lookups.error)}
          onRetry={() => void lookups.refetch()}
        />
      </View>
    );
  }
  return <NewExpense lookups={lookups.data} />;
}

function NewExpense({ lookups }: { lookups: ExpenseFormLookups }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);

  /** Atidarius per nuorodą, ankstesnio ekrano gali nebūti – tada grįžtame į sąrašą. */
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function create(request: ExpenseRequest, photo: ReceiptPhoto | null) {
    const created = await unwrap(api.POST('/api/v1/expenses', { body: request }));
    // Išlaida jau sukurta; jei nuotraukos įkelti nepavyko – tai pasakome, o išlaidos nekartojame.
    let receiptProblem: string | null = null;
    if (photo) {
      try {
        await uploadReceipt(created.id, photo);
      } catch (e) {
        receiptProblem = `Išlaida pateikta, bet čekio įkelti nepavyko: ${errorMessage(e)} Pridėkite jį taisydami išlaidą.`;
      }
    }
    // `refetchType: 'all'`, nes pradžios ekranas uždengtas ir jo užklausos neaktyvios.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
    ]);
    toast(receiptProblem ?? `Išlaida #${created.id} (${formatMoney(created.amount)}) pateikta vadovui.`, receiptProblem ? 'danger' : 'success');
    goBack();
  }

  return (
    <ExpenseForm title="Nauja išlaida" back="Mano išlaidos" lookups={lookups} defaultValues={emptyExpenseForm(today)} today={today} submitTitle="Pateikti išlaidą" onSubmit={create} />
  );
}

const useStyles = makeStyles((t) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.bg },
}));
