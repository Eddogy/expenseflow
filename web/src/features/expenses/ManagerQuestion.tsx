import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { ShortText } from '../../components/ShortText.tsx';
import { formatDateTime } from '../../lib/format.ts';
import { showToast } from '../../lib/toast.ts';

/** The manager's open question and the field for the answer. It stands first on the page: nothing moves until it is answered. */
export function ManagerQuestion({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const question = expense.messages.filter((m) => m.kind === 'Question').pop();
  const answer = useMutation({
    mutationFn: (text: string) => ensureOk(api.POST('/api/v1/expenses/{id}/answer', { params: { path: { id: expense.id } }, body: { text } })),
    onSuccess: async () => {
      showToast(t('Your answer is sent. The expense waits for your manager again.'));
      await Promise.all(['expense', 'expenses', 'dashboard'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
  });
  if (question === undefined) return null;

  return (
    <section className="question" aria-label={t('Question from your manager')}>
      <div>
        <p className="question-who">
          {t('{{name}} asks', { name: question.authorName })} <time>{formatDateTime(question.sentAt)}</time>
        </p>
        <q>{question.text}</q>
      </div>
      <ShortText
        label={t('Your answer')}
        min={2}
        submit={t('Send the answer')}
        pending={answer.isPending}
        error={answer.isError ? errorMessage(answer.error) : undefined}
        onSubmit={(text) => answer.mutate(text)}
      />
    </section>
  );
}
