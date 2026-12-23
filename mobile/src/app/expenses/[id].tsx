// Expense details: data, history and documents. Action buttons are shown only when the server allows the action.
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ensureOk, unwrap } from '@/api/client';
import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import type { ExpenseDetails, ExpenseStatus } from '@/api/types';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { StateMessage } from '@/components/StateMessage';
import { StatusIcon } from '@/components/StatusBadge';
import { t } from '@/i18n';
import { formatDateTimeLt, formatMoney } from '@/lib/format';
import { categoryLabel, documentLabel, statusLabel } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

export default function ExpenseScreen() {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast, confirm } = useFeedback();
  const expenseId = Number(id);
  const query = useQuery({
    queryKey: ['expenses', 'details', expenseId],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/{id}', { params: { path: { id: expenseId } } })),
    enabled: Number.isInteger(expenseId),
  });

  // Deleting: the server also removes the document files, and it refuses for an approved or paid expense.
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: expenseId } } })),
    onSuccess: async () => {
      // The details leave the cache. `refetchType: 'all'`, because the home screen is covered and its queries are inactive.
      queryClient.removeQueries({ queryKey: ['expenses', 'details', expenseId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
      ]);
      toast(t('Expense #{{expenseId}} deleted.', { expenseId }));
      if (router.canGoBack()) router.back();
      else router.replace('/');
    },
    onError: (error) => {
      toast(t('Could not delete it: {{error}}', { error: errorMessage(error) }), 'danger');
      // E.g. the manager has just approved it: refresh, so that the buttons match the new status.
      void query.refetch();
    },
  });

  /** "Are you sure?" – deleting cannot be undone, so we ask before sending the request. */
  async function confirmDelete() {
    const ok = await confirm({
      title: t('Delete expense #{{expenseId}}?', { expenseId }),
      text: t('The expense and its documents will be deleted. This cannot be undone.'),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (ok) remove.mutate();
  }

  const title = t('Expense #{{id}}', { id });
  if (query.isPending || query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <View style={common.screen}>
        <PageHeader title={title} back={t('My expenses')} />
        <View style={styles.center}>
          {query.isPending ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <StateMessage
              icon={isNetworkError(query.error) ? 'cloud-offline-outline' : 'alert-circle-outline'}
              title={notFound ? t('Expense not found') : isNetworkError(query.error) ? t('No connection') : t('Could not load the expense')}
              text={notFound ? t('It was deleted or does not belong to you.') : errorMessage(query.error)}
              onRetry={notFound ? undefined : () => void query.refetch()}
            />
          )}
        </View>
      </View>
    );
  }

  const e = query.data;
  const { canEdit, canDelete } = e.permissions;

  return (
    <View style={common.screen}>
      <PageHeader
        title={title}
        back={t('My expenses')}
        // The server decides which buttons to show (permissions), and it checks the right again when the action comes.
        actions={
          <>
            {canEdit && (
              <Button
                compact
                // A rejected expense has to be corrected, so this is its main action.
                variant={e.status === 'Rejected' ? 'primary' : 'band'}
                title={t('Edit')}
                onPress={() => router.push({ pathname: '/edit-expense/[id]', params: { id: String(e.id) } })}
              />
            )}
            {canDelete && <Button compact variant="band" title={t('Delete')} onPress={() => void confirmDelete()} busy={remove.isPending} />}
          </>
        }
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>
        <Text style={styles.section}>{t('Details')}</Text>
        <View style={styles.fields}>
          <View style={styles.field}>
            <Text style={styles.label}>{t('Amount incl. VAT')}</Text>
            <Text style={styles.amount}>{formatMoney(e.amount)}</Text>
            <Text style={styles.meta}>
              {e.trip ? e.vendorName : t('VAT {{vatAmount}} ({{vatRate}}%)', { vatAmount: formatMoney(e.vatAmount), vatRate: e.vatRate })}
            </Text>
          </View>
          {e.trip ? (
            <>
              <Field label={t('Departure')} value={`${e.trip.from} ${e.trip.leftAt.slice(0, 5)}`} />
              <Field label={t('Return')} value={`${e.trip.to} ${e.trip.backAt.slice(0, 5)}`} />
              <Field label={t('Calculation')} value={e.trip.lines.map((l) => `${l.days} × ${formatMoney(l.perDay)}`).join(' + ')} />
            </>
          ) : (
            <>
              <Field label={t('Date')} value={e.expenseDate} />
              <Field label={t('Vendor')} value={e.vendorName} />
            </>
          )}
          <Field label={t('Project')} value={`${e.projectCode} ${e.projectName}`} />
          <Field label={t('Category')} value={categoryLabel(e.category)} />
          <Field label={t('Document')} value={t('{{type}}, no. {{number}}', { type: documentLabel(e.documentType), number: e.receiptNumber })} />
          <Field label={t('Description')} value={e.description} />
          {e.participants ? <Field label={t('Participants and purpose')} value={e.participants} /> : null}
        </View>

        <View style={styles.rule} />
        <Text style={styles.section}>{t('Progress')}</Text>
        <Flow expense={e} />

        {!e.trip && <View style={styles.rule} />}
        {!e.trip && <Text style={styles.section}>{t('Documents')}</Text>}
        {e.trip ? null : e.receipts.length === 0 ? (
          <View style={styles.missing}>
            <View style={styles.warnRing} />
            <Text style={styles.value}>{t('There is no document yet, and without one your manager cannot approve the expense.')}</Text>
          </View>
        ) : (
          e.receipts.map((r) => (
            <View key={r.id} style={styles.file}>
              <Ionicons name="document-attach-outline" size={20} color={colors.primaryText} />
              <Text style={[styles.value, styles.fileName]} numberOfLines={1}>
                {r.fileName}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

/** One event of the history. status – which mark to show; null – the step has not happened yet (pale). */
interface FlowEvent {
  key: string;
  title: string;
  status: ExpenseStatus | null;
  note: string;
  comment?: string | null;
}

/** The whole path: the steps that have happened and the ones left until payment. */
function flowOf(e: ExpenseDetails): FlowEvent[] {
  const events: FlowEvent[] = [{ key: 'submitted', title: t('Submitted'), status: 'Submitted', note: `${e.employeeName}, ${formatDateTimeLt(e.createdAt)}` }];
  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    events.push({ key: `a${a.id}`, title: statusLabel(a.decision), status: a.decision, note: `${a.approverName}, ${formatDateTimeLt(a.decidedAt)}`, comment: a.comment });
    // Another decision followed the rejection, OR the expense is no longer "Rejected": so the employee corrected and submitted it again.
    if (a.decision === 'Rejected' && (i < decisions.length - 1 || e.status !== 'Rejected')) {
      events.push({ key: `r${a.id}`, title: t('Corrected and submitted again'), status: 'Submitted', note: e.employeeName });
    }
  });
  if (e.paidAt) {
    events.push({ key: 'paid', title: t('Paid'), status: 'Paid', note: `${e.paidByName ?? t('Accounting')}, ${formatDateTimeLt(e.paidAt)}`, comment: e.paymentReference ? t('Payment no. {{paymentReference}}', { paymentReference: e.paymentReference }) : null });
  }
  // The steps still ahead.
  if (e.status === 'Submitted') events.push({ key: 't1', title: t('Approved'), status: null, note: t("Waiting for the manager's decision") }, { key: 't2', title: t('Paid'), status: null, note: '' });
  if (e.status === 'Approved') events.push({ key: 't2', title: t('Paid'), status: null, note: t('Waiting for accounting') });
  if (e.status === 'Rejected') events.push({ key: 't3', title: t('Submitted again'), status: null, note: e.permissions.canEdit ? t('Correct it, and the expense goes back to your manager') : t('Waiting for the correction') });
  return events;
}

function Flow({ expense }: { expense: ExpenseDetails }) {
  const styles = useStyles();
  const events = flowOf(expense);
  return (
    <View>
      {events.map((ev, i) => (
        <View key={ev.key} style={styles.step}>
          <View style={styles.stepRail}>
            {ev.status ? <StatusIcon status={ev.status} size={20} /> : <View style={styles.todoDot} />}
            {i < events.length - 1 && <View style={styles.stepLine} />}
          </View>
          <View style={styles.stepBody}>
            <Text style={[styles.stepTitle, !ev.status && styles.todoText]}>{ev.title}</Text>
            {ev.note ? <Text style={styles.meta}>{ev.note}</Text> : null}
            {ev.comment ? <Text style={styles.value}>{t('"{{comment}}"', { comment: ev.comment })}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 14 },
  section: { fontSize: 18, fontWeight: '700', color: t.colors.textStrong, marginTop: 4 },
  rule: { height: 1, backgroundColor: t.colors.border, marginVertical: 6 },
  fields: { gap: 14 },
  field: { gap: 3 },
  label: { fontSize: 14, color: t.colors.muted },
  value: { fontSize: 16, lineHeight: 23, color: t.colors.textStrong },
  meta: { fontSize: 14, color: t.colors.muted },
  amount: { fontSize: 38, fontWeight: '600', letterSpacing: -0.5, color: t.colors.textStrong, fontVariant: ['tabular-nums'] },
  missing: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  warnRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: t.colors.status.Submitted },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  fileName: { flex: 1 },
  step: { flexDirection: 'row', gap: 14 },
  stepRail: { alignItems: 'center', width: 20 },
  stepLine: { flex: 1, width: 1.5, backgroundColor: t.colors.borderStrong, marginVertical: 4 },
  todoDot: { width: 14, height: 14, marginTop: 3, borderRadius: 7, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.colors.statusTodo },
  stepBody: { flex: 1, gap: 2, paddingBottom: 18 },
  stepTitle: { fontSize: 16, fontWeight: '600', color: t.colors.textStrong },
  todoText: { color: t.colors.muted, fontWeight: '500' },
}));
