// Išlaidos taisymas (R1). Siunčiama rowVersion: jei išlaida jau pakeista, serveris grąžina 409 (R17).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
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
  const { colors, common } = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const expenseId = Number(id);
  // Tas pats raktas kaip peržiūros ekrane, todėl forma atsidaro iškart iš talpyklos.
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
        <PageHeader title="Išlaidos taisymas" back={`Išlaida #${id}`} />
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
        <PageHeader title="Išlaidos taisymas" back={`Išlaida #${id}`} />
        <View style={styles.center}>
        <StateMessage
          icon={isNetworkError(failed) ? 'cloud-offline-outline' : 'alert-circle-outline'}
          title={notFound ? 'Išlaidos nerasta' : isNetworkError(failed) ? 'Nėra ryšio' : 'Nepavyko įkelti'}
          text={notFound ? 'Ji ištrinta arba nepriklauso jums.' : errorMessage(failed)}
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
  const { common, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);
  const rejected = expense.status === 'Atmesta';

  // Teisę nusprendžia serveris: patvirtintos ar apmokėtos išlaidos taisyti negalima.
  if (!expense.permissions.canEdit) {
    return (
 <View style={common.screen}>
        <PageHeader title="Išlaidos taisymas" back={`Išlaida #${expense.id}`} />
        <View style={styles.center}>
        <StateMessage icon="lock-closed-outline" title="Taisyti nebegalima" text="Ši išlaida jau patvirtinta arba apmokėta." />
        </View>
      </View>
    );
  }

  // R16: neaktyvus pardavėjas ar projektas paliekamas sąraše, jei jis jau pasirinktas šioje išlaidoje.
  const formLookups: ExpenseFormLookups = {
    ...lookups,
    vendors: lookups.vendors.some((v) => v.id === expense.vendorId)
      ? lookups.vendors
      : [...lookups.vendors, { id: expense.vendorId, name: expense.vendorName, vatCode: expense.vendorVatCode, category: expense.category }],
    projects: lookups.projects.some((p) => p.id === expense.projectId)
      ? lookups.projects
      : [...lookups.projects, { id: expense.projectId, code: expense.projectCode, name: expense.projectName, startDate: '2000-01-01', endDate: null }],
  };
  const rejection = rejected ? [...expense.approvals].reverse().find((a) => a.decision === 'Atmesta') : undefined;

  async function save(request: ExpenseRequest, photo: ReceiptPhoto | null) {
    await unwrap(
      api.PUT('/api/v1/expenses/{id}', {
        params: { path: { id: expense.id } },
        body: { expense: request, rowVersion: expense.rowVersion },
      }),
    );
    // Duomenys jau išsaugoti; nepavykus įkelti nuotraukos – tai pasakome, bet taisymo nekartojame.
    let receiptProblem = '';
    if (photo) {
      try {
        await uploadReceipt(expense.id, photo);
      } catch (e) {
        receiptProblem = ` Nuotraukos įkelti nepavyko: ${errorMessage(e)}`;
      }
    }
    // Peržiūra, sąrašas ir suvestinė pasenę (būsena galėjo pasikeisti iš „Atmesta“ į „Pateikta“).
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
    ]);
    toast(
      (rejected ? `Išlaida #${expense.id} pataisyta ir vėl pateikta vadovui.` : 'Pakeitimai išsaugoti.') + receiptProblem,
      receiptProblem ? 'danger' : 'success',
    );
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/expenses/[id]', params: { id: String(expense.id) } });
  }

  return (
    <>
      <ExpenseForm
        title={`Išlaidos #${expense.id} taisymas`}
        back={`Išlaida #${expense.id}`}
        lookups={formLookups}
        defaultValues={expenseFormFromDetails(expense)}
        today={today}
        originalDate={expense.expenseDate}
        existingReceipts={expense.receipts.length}
        submitTitle={rejected ? 'Išsaugoti ir pateikti iš naujo' : 'Išsaugoti'}
        onSubmit={save}
        subtitle={rejected ? (rejection?.comment ? `Vadovas atmetė: „${rejection.comment}“` : 'Vadovas atmetė be komentaro.') : undefined}
        header={
          rejected && <Text style={type.meta}>Išsaugojus išlaida vėl bus „Pateikta“ ir grįš vadovui; atmetimas liks eigoje.</Text>
        }
      />
    </>
  );
}

const useStyles = makeStyles(() => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
