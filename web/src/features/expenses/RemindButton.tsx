import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { showToast } from '../../lib/toast.ts';

/** A polite nudge: the expense goes to the top of the manager's list. The server allows it once in three days. */
export function RemindButton({ expenseId }: { expenseId: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const remind = useMutation({
    mutationFn: () => ensureOk(api.POST('/api/v1/expenses/{id}/remind', { params: { path: { id: expenseId } } })),
    onSuccess: async () => {
      showToast(t('Your manager will see this expense first.'));
      await queryClient.invalidateQueries({ queryKey: ['expense', expenseId] });
    },
    onError: (error) => showToast(errorMessage(error), 'danger'),
  });
  return (
    <button type="button" className="button button-second button-small" disabled={remind.isPending} onClick={() => remind.mutate()}>
      {t('Remind')}
    </button>
  );
}
