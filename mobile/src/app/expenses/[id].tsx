// Išlaidos peržiūra: duomenys, eiga ir dokumentai; veiksmų mygtukai rodomi tik serveriui leidus.
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ensureOk, unwrap } from '@/api/client';
import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import type { ExpenseDetails, ExpenseStatus } from '@/api/types';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { StateMessage } from '@/components/StateMessage';
import { StatusIcon } from '@/components/StatusBadge';
import { demoRole } from '@/demo/demoMode';
import { formatDateTimeLt, formatMoney } from '@/lib/format';
import { categoryLabels, documentLabels } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

export default function ExpenseScreen() {
  // Atgal – į tą sąrašą, iš kurio atėjome: vadovas – į laukiančias tvirtinimo.
  const BACK = demoRole() === 'manager' ? 'Laukia patvirtinimo' : 'Mano išlaidos';
  const { colors, common } = useTheme();
  const styles = useStyles();
  // Išlaidos numeris ateina iš maršruto: /expenses/8 → id = „8“.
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

  // Trynimas (R1, R19): serveris kartu pašalina ir dokumentų failus; patvirtintos ar apmokėtos trinti neleidžia.
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/expenses/{id}', { params: { path: { id: expenseId } } })),
    onSuccess: async () => {
      // Peržiūra išmetama iš talpyklos; `refetchType: 'all'`, nes pradžios ekranas uždengtas ir jo užklausos neaktyvios.
      queryClient.removeQueries({ queryKey: ['expenses', 'details', expenseId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
      ]);
      toast(`Išlaida #${expenseId} ištrinta.`);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    },
    onError: (error) => {
      toast(`Ištrinti nepavyko: ${errorMessage(error)}`, 'danger');
      // Pvz., vadovas ką tik patvirtino – atnaujiname, kad mygtukai atitiktų naują būseną.
      void query.refetch();
    },
  });

  // Vadovo sprendimas: komentaras (atmetant – privalomas) ir patvirtinimas arba atmetimas.
  const [comment, setComment] = useState('');
  const decide = useMutation({
    mutationFn: (approve: boolean) => {
      const path = { expenseId };
      const rowVersion = query.data?.rowVersion ?? '';
      return ensureOk(
        approve
          ? api.POST('/api/v1/approvals/{expenseId}/approve', { params: { path }, body: { comment: comment.trim() || null, rowVersion } })
          : api.POST('/api/v1/approvals/{expenseId}/reject', { params: { path }, body: { comment: comment.trim(), rowVersion } }),
      );
    },
    onSuccess: async (_, approve) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['approvals'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
      ]);
      toast(approve ? `Išlaida #${expenseId} patvirtinta.` : `Išlaida #${expenseId} atmesta – grąžinta darbuotojui taisyti.`);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    },
    onError: (error) => toast(errorMessage(error), 'danger'),
  });

  /** Atmesti be priežasties negalima – darbuotojas turi žinoti, ką taisyti. */
  function reject() {
    if (!comment.trim()) {
      toast('Parašykite, kodėl atmetate – darbuotojas žinos, ką pataisyti.', 'danger');
      return;
    }
    decide.mutate(false);
  }

  /** „Ar tikrai?“ – trynimo atšaukti negalima, todėl paklausiame prieš siųsdami užklausą. */
  async function confirmDelete() {
    const ok = await confirm({
      title: `Ištrinti išlaidą #${expenseId}?`,
      text: 'Išlaida ir pridėti dokumentai bus pašalinti. Šio veiksmo atšaukti negalima.',
      confirmLabel: 'Ištrinti',
      danger: true,
    });
    if (ok) remove.mutate();
  }

  const title = `Išlaida #${id}`;
  if (query.isPending || query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <View style={common.screen}>
        <PageHeader title={title} back={BACK} />
        <View style={styles.center}>
          {query.isPending ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <StateMessage
              icon={isNetworkError(query.error) ? 'cloud-offline-outline' : 'alert-circle-outline'}
              title={notFound ? 'Išlaidos nerasta' : isNetworkError(query.error) ? 'Nėra ryšio' : 'Nepavyko įkelti'}
              text={notFound ? 'Ji ištrinta arba nepriklauso jums.' : errorMessage(query.error)}
              onRetry={notFound ? undefined : () => void query.refetch()}
            />
          )}
        </View>
      </View>
    );
  }

  const e = query.data;
  const { canEdit, canDelete, canApprove } = e.permissions;

  return (
    <View style={common.screen}>
      <PageHeader
        title={title}
        back={BACK}
        // Kuriuos mygtukus rodyti, sprendžia serveris (permissions); veiksmo teisę jis tikrina ir pats.
        actions={
          <>
            {canEdit && (
              <Button
                compact
                // Atmestą išlaidą reikia pataisyti, todėl jai tai pagrindinis veiksmas.
                variant={e.status === 'Atmesta' ? 'primary' : 'band'}
                title="Taisyti"
                onPress={() => router.push({ pathname: '/edit-expense/[id]', params: { id: String(e.id) } })}
              />
            )}
            {canDelete && <Button compact variant="band" title="Ištrinti" onPress={() => void confirmDelete()} busy={remove.isPending} />}
          </>
        }
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>
        <Text style={styles.section}>Duomenys</Text>
        <View style={styles.fields}>
          <View style={styles.field}>
            <Text style={styles.label}>Suma su PVM</Text>
            <Text style={styles.amount}>{formatMoney(e.amount)}</Text>
            <Text style={styles.meta}>
              PVM {formatMoney(e.vatAmount)} ({e.vatRate} %)
            </Text>
          </View>
          <Field label="Data" value={e.expenseDate} />
          <Field label="Pardavėjas" value={e.vendorName} />
          <Field label="Projektas" value={`${e.projectCode} ${e.projectName}`} />
          <Field label="Kategorija" value={categoryLabels[e.category]} />
          <Field label="Dokumentas" value={`${documentLabels[e.documentType]}, Nr. ${e.receiptNumber}`} />
          <Field label="Aprašymas" value={e.description} />
          {e.participants ? <Field label="Dalyviai ir tikslas" value={e.participants} /> : null}
        </View>

        <View style={styles.rule} />
        <Text style={styles.section}>Eiga</Text>
        <Flow expense={e} />

        <View style={styles.rule} />
        <Text style={styles.section}>Dokumentai</Text>
        {e.receipts.length === 0 ? (
          <View style={styles.missing}>
            <View style={styles.warnRing} />
            <Text style={styles.value}>Dokumentas nepridėtas – be jo vadovas negalės patvirtinti.</Text>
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

        {canApprove && (
          <>
            <View style={styles.rule} />
            <Text style={styles.section}>Sprendimas</Text>
            <TextInput
              style={styles.comment}
              value={comment}
              onChangeText={setComment}
              placeholder="Komentaras (atmetant – privalomas)"
              placeholderTextColor={colors.placeholder}
              multiline
              maxLength={500}
            />
            <View style={styles.decision}>
              <View style={styles.decisionButton}>
                <Button title="Atmesti" variant="danger" icon="close" onPress={reject} disabled={decide.isPending} />
              </View>
              <View style={styles.decisionButton}>
                <Button title="Patvirtinti" icon="checkmark" onPress={() => decide.mutate(true)} busy={decide.isPending} />
              </View>
            </View>
          </>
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

/** Vienas eigos įvykis; status – kurį ženklą rodyti; null – žingsnis dar neįvyko (blankus). */
interface FlowEvent {
  key: string;
  title: string;
  status: ExpenseStatus | null;
  note: string;
  comment?: string | null;
}

/** Visa eiga: įvykę žingsniai ir likę iki apmokėjimo. */
function flowOf(e: ExpenseDetails): FlowEvent[] {
  const events: FlowEvent[] = [{ key: 'submitted', title: 'Pateikta', status: 'Pateikta', note: `${e.employeeName}, ${formatDateTimeLt(e.createdAt)}` }];
  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    events.push({ key: `a${a.id}`, title: a.decision, status: a.decision, note: `${a.approverName}, ${formatDateTimeLt(a.decidedAt)}`, comment: a.comment });
    // Po atmetimo sekė kitas sprendimas ARBA išlaida nebe „Atmesta“ – vadinasi, darbuotojas ją pataisė ir pateikė iš naujo.
    if (a.decision === 'Atmesta' && (i < decisions.length - 1 || e.status !== 'Atmesta')) {
      events.push({ key: `r${a.id}`, title: 'Pataisyta ir pateikta iš naujo', status: 'Pateikta', note: e.employeeName });
    }
  });
  if (e.paidAt) {
    events.push({ key: 'paid', title: 'Apmokėta', status: 'Apmoketa', note: `${e.paidByName ?? 'Buhalterija'}, ${formatDateTimeLt(e.paidAt)}`, comment: e.paymentReference ? `Mokėjimo Nr. ${e.paymentReference}` : null });
  }
  // Likę žingsniai.
  if (e.status === 'Pateikta') events.push({ key: 't1', title: 'Patvirtinta', status: null, note: 'Laukia vadovo sprendimo' }, { key: 't2', title: 'Apmokėta', status: null, note: '' });
  if (e.status === 'Patvirtinta') events.push({ key: 't2', title: 'Apmokėta', status: null, note: 'Laukia buhalterijos' });
  if (e.status === 'Atmesta') events.push({ key: 't3', title: 'Pateikta iš naujo', status: null, note: e.permissions.canEdit ? 'Pataisykite – išlaida grįš vadovui' : 'Laukia pataisymų' });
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
            {ev.comment ? <Text style={styles.value}>„{ev.comment}“</Text> : null}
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
  warnRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: t.colors.status.Pateikta },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  fileName: { flex: 1 },
  step: { flexDirection: 'row', gap: 14 },
  stepRail: { alignItems: 'center', width: 20 },
  stepLine: { flex: 1, width: 1.5, backgroundColor: t.colors.borderStrong, marginVertical: 4 },
  todoDot: { width: 14, height: 14, marginTop: 3, borderRadius: 7, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.colors.statusTodo },
  stepBody: { flex: 1, gap: 2, paddingBottom: 18 },
  stepTitle: { fontSize: 16, fontWeight: '600', color: t.colors.textStrong },
  todoText: { color: t.colors.muted, fontWeight: '500' },
  // Komentaro laukas: kelios eilutės, rėmelis kaip kitų formos laukų.
  comment: {
    minHeight: 84,
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
    color: t.colors.textStrong,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  // Du mygtukai greta, po lygiai pločio.
  decision: { flexDirection: 'row', gap: 12 },
  decisionButton: { flex: 1 },
}));
