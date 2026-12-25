import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, ensureOk } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { refreshExpenses } from '@/api/queries';
import type { ExpenseDetails } from '@/api/types';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { WordsSheet } from './WordsSheet';

/** The accountant found a mistake in an approved expense: it goes back to its author, and later to the manager again. */
export function SendBack({ expense: e, onSent }: { expense: ExpenseDetails; onSent: () => void }) {
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const send = useMutation({
    mutationFn: (comment: string) => ensureOk(api.POST('/api/v1/payments/{expenseId}/send-back', { params: { path: { expenseId: e.id } }, body: { comment, rowVersion: e.rowVersion } })),
    onSuccess: () => {
      setOpen(false);
      toast(t('Expense #{{id}} is sent back.', { id: e.id }));
      void refreshExpenses(client);
      onSent();
    },
  });
  return (
    <>
      <Button title={t('Send back to correct')} variant="second" onPress={() => setOpen(true)} />
      <WordsSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('Send it back to {{name}}', { name: e.employeeName })}
        label={t('What to correct')}
        submit={t('Send back')}
        busy={send.isPending}
        error={send.isError ? errorMessage(send.error) : undefined}
        onSubmit={(words) => send.mutate(words)}
      />
    </>
  );
}
