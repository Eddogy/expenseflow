import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api, ensureOk } from '@/api/client';
import { errorMessage } from '@/api/errors';
import type { ExpenseDetails } from '@/api/types';
import { historyOf } from '@/lib/expenseHistory';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Icon } from './Icon';
import { StatusMark } from './StatusBadge';

/** What has happened with the expense and what is still ahead until the money is paid. */
export function History({ expense }: { expense: ExpenseDetails }) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const events = historyOf(expense, expense.permissions.canEdit);
  return (
    <View>
      {events.map((event, i) => (
        <View key={event.key} style={styles.step}>
          <View style={styles.rail}>
            {event.look === 'todo' ? <View style={styles.dot} /> : event.look === 'talk' ? <Icon name="talk" size={19} color={colors.muted} /> : <StatusMark status={event.look} size={19} />}
            {i < events.length - 1 && <View style={styles.line} />}
          </View>
          <View style={styles.body}>
            <Text style={[styles.title, event.look === 'todo' && styles.todo]}>{event.title}</Text>
            {(event.who || event.when) && <Text style={type.meta}>{[event.who, event.when].filter(Boolean).join('\n')}</Text>}
            {event.words ? <Text style={styles.words}>{event.words}</Text> : null}
            {event.key === 't-approve' && expense.permissions.canRemind && <Remind expenseId={expense.id} />}
          </View>
        </View>
      ))}
    </View>
  );
}

/** A polite nudge: the expense goes to the top of the manager's list. The server allows it once in three days. */
function Remind({ expenseId }: { expenseId: number }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const remind = useMutation({
    mutationFn: () => ensureOk(api.POST('/api/v1/expenses/{id}/remind', { params: { path: { id: expenseId } } })),
    onSuccess: async () => {
      toast(t('Your manager will see this expense first.'));
      await client.invalidateQueries({ queryKey: ['expenses', 'details', expenseId] });
    },
    onError: (error) => toast(errorMessage(error), 'danger'),
  });
  return (
    <View style={styles.remind}>
      <Button title={t('Remind')} icon="bell" variant="second" small busy={remind.isPending} onPress={() => remind.mutate()} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  step: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center', width: 20, paddingTop: 2 },
  line: { flex: 1, width: 1.5, backgroundColor: t.colors.border, marginVertical: 5 },
  dot: { width: 13, height: 13, margin: 3, borderRadius: 7, borderWidth: 1.5, borderColor: t.colors.borderStrong },
  body: { flex: 1, gap: 2, paddingBottom: 20 },
  title: { fontSize: 16, fontWeight: '600', lineHeight: 23, color: t.colors.textStrong },
  todo: { fontWeight: '500', color: t.colors.muted },
  words: { fontSize: 16, lineHeight: 23, color: t.colors.text, marginTop: 4, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: t.colors.border },
  remind: { flexDirection: 'row', marginTop: 8 },
}));
