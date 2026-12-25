// The manager: expenses of the team that wait for a decision, the oldest first.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api, ensureOk } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { approvalsQuery, refreshExpenses } from '@/api/queries';
import type { ApprovalQueueItem } from '@/api/types';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { Icon, type IconName } from '@/components/Icon';
import { NameAndAmount } from '@/components/NameAndAmount';
import { Page } from '@/components/Page';
import { Ticket } from '@/components/Paper';
import { StateMessage } from '@/components/StateMessage';
import { daysSince } from '@/lib/expenseHistory';
import { formatMoney } from '@/lib/format';
import { lacksDocument } from '@/lib/labels';
import { canApproveTogether, oldest, totalOf } from '@/lib/queue';
import { makeStyles, useTheme } from '@/theme';

export default function ApprovalsScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const query = useQuery(approvalsQuery());
  const items = query.data ?? [];
  const waiting = items.filter((e) => !e.waitsForAnswer);
  const asked = items.filter((e) => e.waitsForAnswer);
  const together = waiting.filter(canApproveTogether);
  const lead =
    waiting.length > 0
      ? t('{{total}} from {{count}} people, the oldest of {{date}}.', { total: formatMoney(totalOf(waiting)), count: new Set(waiting.map((e) => e.employeeId)).size, date: oldest(waiting.map((e) => e.expenseDate)) })
      : undefined;
  return (
    <Page title={t('Approvals')} back={t('Home')} needs={[query]} lead={lead} bar={together.length > 1 && <ApproveTogether items={together} />}>
      {items.length === 0 && <StateMessage icon="tick" title={t('Everything is decided')} text={t('Nothing to approve. New expenses from your team will appear here.')} />}
      <View style={styles.list}>
        <Queue items={waiting} />
      </View>
      {asked.length > 0 && (
        <>
          <Text style={[type.section, styles.part]} accessibilityRole="header">
            {t('You asked and wait for an answer')}
          </Text>
          <Queue items={asked} />
        </>
      )}
    </Page>
  );
}

function Queue({ items }: { items: readonly ApprovalQueueItem[] }) {
  const { type } = useTheme();
  const { t } = useTranslation();
  const styles = useStyles();
  const router = useRouter();
  return items.map((e, i) => (
    <Ticket
      key={e.id}
      first={i === 0}
      last={i === items.length - 1}
      onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(e.id), from: 'approvals' } })}
      accessibilityRole="button"
      style={styles.ticket}
    >
      <NameAndAmount name={e.vendorName} amount={e.amount} />
      <View style={styles.who}>
        <Text style={type.meta}>{e.employeeName}</Text>
        <Text style={type.meta}>{e.expenseDate}</Text>
      </View>
      {e.answer !== null && <Note icon="talk" text={e.answer} />}
      {e.reminded && e.answer === null && <Note icon="bell" text={t('Reminds you: waiting {{count}} days', { count: daysSince(e.waitingSince) })} />}
      {lacksDocument(e) && <Note icon="alert" text={t('No document – cannot be approved')} warning />}
      {e.warnings.map((warning) => (
        <Note key={warning.code} icon="alert" text={warning.message} warning />
      ))}
    </Ticket>
  ));
}

function Note({ icon, text, warning = false }: { icon: IconName; text: string; warning?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.note}>
      <Icon name={icon} size={17} color={warning ? colors.warning : colors.muted} style={styles.noteIcon} />
      <Text style={[styles.noteText, warning && styles.warning]}>{text}</Text>
    </View>
  );
}

/** Each one is approved separately: the server checks the rules and the version of each, and the refused ones stay in the list. */
function ApproveTogether({ items }: { items: readonly ApprovalQueueItem[] }) {
  const { t } = useTranslation();
  const { toast, confirm } = useFeedback();
  const client = useQueryClient();
  const approve = useMutation({
    mutationFn: async () => {
      const refused: string[] = [];
      for (const e of items) {
        try {
          await ensureOk(api.POST('/api/v1/approvals/{expenseId}/approve', { params: { path: { expenseId: e.id } }, body: { comment: null, rowVersion: e.rowVersion } }));
        } catch (error) {
          refused.push(`#${e.id} – ${errorMessage(error)}`);
        }
      }
      return refused;
    },
    onSuccess: async (refused) => {
      const count = items.length - refused.length;
      if (refused.length === 0) toast(t('Approved: {{count}} expenses.', { count }));
      else toast(`${t('Approved: {{count}} expenses.', { count })} ${t('Not approved: {{list}}', { list: refused.join(' ') })}`, 'danger');
      await refreshExpenses(client);
    },
  });

  async function ask() {
    const [count, total] = [items.length, formatMoney(totalOf(items))];
    const ok = await confirm({
      title: t('Approve together?'),
      text: t('Approve {{count}} expenses, {{total}} in total? All have a document and no warnings. Accounting pays them next.', { count, total }),
      confirmLabel: t('Approve all'),
    });
    if (ok) approve.mutate();
  }
  return <Button title={t('Approve {{number}} without remarks', { number: items.length })} variant="second" icon="tick" busy={approve.isPending} onPress={() => void ask()} />;
}

const useStyles = makeStyles((t) => ({
  list: { marginTop: 16 },
  part: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 10 },
  ticket: { gap: 3 },
  who: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  note: { flexDirection: 'row', gap: 8, marginTop: 3 },
  noteIcon: { marginTop: 2 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500', color: t.colors.text },
  warning: { color: t.colors.warning },
}));
