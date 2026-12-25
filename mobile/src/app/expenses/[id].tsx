// One expense: where its money is now, what has to be done, its document, the data and the history. The manager and the accountant decide here.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ensureOk } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { expenseQuery, meQuery, refreshExpenses } from '@/api/queries';
import type { ExpenseDetails } from '@/api/types';
import { Button, IconButton } from '@/components/Button';
import { Decision, Warnings } from '@/components/Decision';
import { Documents } from '@/components/Documents';
import { ExpenseFailed } from '@/components/ExpenseFailed';
import { Fact, Facts } from '@/components/Facts';
import { useFeedback } from '@/components/Feedback';
import { History } from '@/components/History';
import { ManagerQuestion } from '@/components/ManagerQuestion';
import { ClockCover } from '@/components/Night';
import { Notice } from '@/components/Notice';
import { BottomBar } from '@/components/Page';
import { PageHeader, useGoBack } from '@/components/PageHeader';
import { PerDiemSlip } from '@/components/PerDiemSlip';
import { SendBack } from '@/components/SendBack';
import { StatusBadge } from '@/components/StatusBadge';
import { lastRejection } from '@/lib/expenseHistory';
import { formatMoney, formatPercent } from '@/lib/format';
import { categoryLabel, documentLabel } from '@/lib/labels';
import { canNameBuyer } from '@/lib/vat';
import { fixed, makeStyles, useTheme } from '@/theme';

export default function ExpenseScreen() {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const { id, from } = useLocalSearchParams<{ id: string; from?: 'approvals' | 'payments' }>();
  const back = from === 'approvals' ? t('Approvals') : from === 'payments' ? t('Payments') : t('My expenses');
  const query = useQuery(expenseQuery(Number(id)));
  if (query.data) return <Expense expense={query.data} back={back} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />;
  return (
    <View style={common.screen}>
      <PageHeader title={t('Expense #{{id}}', { id })} back={back} />
      {query.isError ? (
        <ExpenseFailed error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <View style={common.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      )}
    </View>
  );
}

function Expense({ expense: e, back, refreshing, onRefresh }: { expense: ExpenseDetails; back: string; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation();
  const { colors, common, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const { toast, confirm } = useFeedback();
  // The server says what is allowed, and it checks the right again when the action comes
  const { canEdit, canDelete, canAnswer, canApprove, canSendBack } = e.permissions;
  const me = useQuery(meQuery()).data;
  const isMine = me === undefined || me.employeeId === e.employeeId;

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: e.id } } })),
    onSuccess: async () => {
      client.removeQueries({ queryKey: ['expenses', 'details', e.id] });
      await refreshExpenses(client);
      toast(t('Expense #{{expenseId}} deleted.', { expenseId: e.id }));
      goBack();
    },
    onError: (error) => {
      toast(t('Could not delete it: {{error}}', { error: errorMessage(error) }), 'danger');
      onRefresh(); // e.g. the manager has just approved it, so the buttons are different now
    },
  });

  async function askAndDelete() {
    const ok = await confirm({
      title: t('Delete expense #{{expenseId}}?', { expenseId: e.id }),
      text: t('The expense and its documents will be deleted. This cannot be undone.'),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (ok) remove.mutate();
  }

  const edit = () => router.push(e.trip ? { pathname: '/trip', params: { id: String(e.id) } } : { pathname: '/edit-expense/[id]', params: { id: String(e.id) } });
  const rejection = lastRejection(e);

  return (
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 36 + (canApprove ? 0 : insets.bottom) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} progressBackgroundColor={colors.surface} progressViewOffset={insets.top} tintColor={fixed.mint} />}
      >
        <PageHeader
          title={e.vendorName}
          back={back}
          actions={
            <>
              {canEdit && <IconButton icon="pen" size={21} label={t('Edit')} color={fixed.nightText} onPress={edit} />}
              {canDelete && <IconButton icon="trash" size={21} label={t('Delete')} color={fixed.nightText} onPress={() => void askAndDelete()} />}
            </>
          }
        >
          <Text style={styles.amount} maxFontSizeMultiplier={1.4} adjustsFontSizeToFit numberOfLines={1}>
            {formatMoney(e.amount)}
          </Text>
          <View style={styles.state}>
            <StatusBadge status={e.status} onNight />
            <Text style={styles.number}>#{e.id}</Text>
          </View>
        </PageHeader>

        <View style={styles.content}>
          {canAnswer && <ManagerQuestion expense={e} />}
          {canApprove && <Warnings expense={e} />}
          {rejection && (
            <View style={styles.returned}>
              <Notice tone="warning" text={rejection.comment ? t('{{name}} returned this expense: "{{comment}}"', { name: rejection.approverName, comment: rejection.comment }) : t('{{name}} returned this expense.', { name: rejection.approverName })} />
              {canEdit && <Button title={t('Correct it')} icon="pen" onPress={edit} />}
            </View>
          )}

          {e.trip ? <PerDiemSlip trip={e.trip} /> : <Documents expense={e} isMine={isMine} />}

          <Facts>
            {!isMine && <Fact first name={t('Employee')} value={e.employeeName} />}
            {!e.trip && <Fact name={t('VAT')} value={`${formatMoney(e.vatAmount)} (${formatPercent(e.vatRate)})`} first={isMine} />}
            {!e.trip && <Fact name={t('Date')} value={e.expenseDate} />}
            {!e.trip && <Fact name={t('Category')} value={categoryLabel(e.category)} />}
            <Fact first={isMine && e.trip !== null} name={t('Project')} value={`${e.projectCode} ${e.projectName}`} />
            <Fact name={documentLabel(e.documentType)} value={`${t('no.')}\u00A0${e.receiptNumber}`} />
            {canNameBuyer(e.documentType, e.category, e.amount) && <Fact name={t('Company on the receipt')} value={e.buyerNamed ? t('Yes') : t('No')} />}
            <Fact name={e.trip ? t('Purpose of the trip') : t('Description')} value={e.description} />
            {e.participants ? <Fact name={t('Participants and purpose')} value={e.participants} /> : null}
            {e.companyCard && <Fact name={t('Paid with')} value={t("Company's bank card")} />}
          </Facts>

          <Text style={[type.section, styles.progress]} accessibilityRole="header">
            {t('Progress')}
          </Text>
          <History expense={e} />
          {canSendBack && <SendBack expense={e} onSent={goBack} />}
        </View>
      </ScrollView>
      {canApprove && (
        <BottomBar>
          <Decision expense={e} onDecided={goBack} />
        </BottomBar>
      )}
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  amount: { fontSize: 40, fontWeight: '700', letterSpacing: -1.2, lineHeight: 50, color: fixed.white, fontVariant: ['tabular-nums'], marginTop: 2 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  number: { fontSize: 15, color: fixed.nightMuted },
  content: { padding: 16, gap: 18 },
  returned: { gap: 14, padding: 16, borderRadius: 12, backgroundColor: t.colors.surface },
  progress: { marginTop: 4 },
}));
