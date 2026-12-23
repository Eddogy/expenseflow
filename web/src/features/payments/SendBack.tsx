import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { ShortText } from '../../components/ShortText.tsx';
import { showToast } from '../../lib/toast.ts';

/** The accountant has found a mistake the manager missed. Folded, because usually an approved expense is simply paid. */
export function SendBack({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const send = useMutation({
    mutationFn: (comment: string) =>
      ensureOk(api.POST('/api/v1/payments/{expenseId}/send-back', { params: { path: { expenseId: expense.id } }, body: { comment, rowVersion: expense.rowVersion } })),
    onSuccess: async () => {
      showToast(t('Expense #{{id}} went back to {{name}}.', { id: expense.id, name: expense.employeeName }));
      await Promise.all(['payments', 'expense', 'expenses', 'dashboard'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
  });

  if (!open) {
    return (
      <button type="button" className="button button-quiet button-small pay-open" onClick={() => setOpen(true)}>
        {t('Found a mistake? Send it back')}
      </button>
    );
  }

  return (
    <ShortText
      label={t('What should {{name}} correct?', { name: expense.employeeName })}
      min={5}
      submit={t('Send back')}
      pending={send.isPending}
      error={send.isError ? errorMessage(send.error) : undefined}
      opened
      extra={
        <button type="button" className="button button-quiet" onClick={() => setOpen(false)}>
          {t('Cancel')}
        </button>
      }
      onSubmit={(comment) => send.mutate(comment)}
    />
  );
}
