import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api, ensureOk } from '@/api/client';
import { ApiError, errorMessage } from '@/api/errors';
import { approvalsQuery, refreshExpenses } from '@/api/queries';
import type { ExpenseDetails } from '@/api/types';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Notice } from './Notice';
import { WordsSheet } from './WordsSheet';

type Kind = 'approve' | 'reject' | 'ask';

/** What the manager can do with an expense of their team. The buttons stay at the bottom while the document is being looked at. */
export function Decision({ expense: e, onDecided }: { expense: ExpenseDetails; onDecided: () => void }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const [writing, setWriting] = useState<'reject' | 'ask' | null>(null);
  const inQueue = useQuery(approvalsQuery()).data?.find((item) => item.id === e.id);

  const decide = useMutation({
    // rowVersion is what the manager saw: if somebody has changed the expense since, the server answers 409
    mutationFn: ({ kind, words }: { kind: Kind; words: string }) => {
      const params = { path: { expenseId: e.id } };
      const { rowVersion } = e;
      if (kind === 'approve') return ensureOk(api.POST('/api/v1/approvals/{expenseId}/approve', { params, body: { comment: null, rowVersion } }));
      if (kind === 'reject') return ensureOk(api.POST('/api/v1/approvals/{expenseId}/reject', { params, body: { comment: words, rowVersion } }));
      return ensureOk(api.POST('/api/v1/approvals/{expenseId}/ask', { params, body: { text: words, rowVersion } }));
    },
    onSuccess: (_data, { kind }) => {
      setWriting(null);
      toast({ approve: t('Expense #{{id}} approved.', { id: e.id }), reject: t('Expense #{{id}} rejected.', { id: e.id }), ask: t('Your question about expense #{{id}} is sent.', { id: e.id }) }[kind]);
      void refreshExpenses(client);
      onDecided();
    },
    onError: (error) => {
      if (!(error instanceof ApiError) || error.status !== 409) return;
      setWriting(null);
      void refreshExpenses(client); // the manager has to see what has changed before deciding
    },
  });

  // The list is loaded again by itself and this page is not, so the list knows first that the author has changed something
  const hasChanged = inQueue !== undefined && inQueue.rowVersion !== e.rowVersion && !decide.isPending;
  if (hasChanged) {
    return (
      <>
        <Text style={type.body}>
          {t('This expense has just been changed.')} {t('You still see the earlier version.')}
        </Text>
        <Button title={t('Show the new one')} icon="again" onPress={() => void refreshExpenses(client)} />
      </>
    );
  }

  const hasProof = e.trip !== null || e.receipts.length > 0;
  const refused = decide.isError ? errorMessage(decide.error) : undefined;
  return (
    <>
      {refused && writing === null && <Notice text={refused} />}
      <Button title={t('Approve')} icon="tick" disabled={!hasProof} busy={decide.isPending && writing === null} onPress={() => decide.mutate({ kind: 'approve', words: '' })} />
      <View style={styles.two}>
        <View style={styles.half}>
          <Button title={t('Ask')} variant="second" disabled={decide.isPending} onPress={() => setWriting('ask')} />
        </View>
        <View style={styles.half}>
          <Button title={t('Reject')} variant="danger" disabled={decide.isPending} onPress={() => setWriting('reject')} />
        </View>
      </View>
      <WordsSheet
        key={writing}
        open={writing !== null}
        onClose={() => setWriting(null)}
        title={writing === 'ask' ? t('Ask {{name}}', { name: e.employeeName }) : t('Send it back to {{name}}', { name: e.employeeName })}
        label={writing === 'ask' ? t('Question') : t('What to correct')}
        submit={writing === 'ask' ? t('Send the question') : t('Reject')}
        busy={decide.isPending}
        error={refused}
        onSubmit={(words) => writing && decide.mutate({ kind: writing, words })}
      />
    </>
  );
}

/** What the server noticed. It does not stop the approval: the person decides. */
export function Warnings({ expense }: { expense: ExpenseDetails }) {
  const styles = useStyles();
  const inQueue = useQuery(approvalsQuery()).data?.find((item) => item.id === expense.id);
  if (!inQueue || inQueue.warnings.length === 0) return null;
  return (
    <View style={styles.warnings}>
      {inQueue.warnings.map((warning) => (
        <Notice key={warning.code} tone="warning" text={warning.message} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  two: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
  warnings: { gap: 8 },
}));
