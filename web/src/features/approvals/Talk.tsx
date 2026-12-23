import { useTranslation } from 'react-i18next';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { formatDateTime } from '../../lib/format.ts';

/** The last question and what was answered. The manager comes back to the expense because of it, so it is not left in the history. */
export function Talk({ expense }: { expense: ExpenseDetailsDto }) {
  const { t } = useTranslation();
  const asked = expense.messages.findLastIndex((m) => m.kind === 'Question');
  const question = expense.messages[asked];
  if (question === undefined) return null;
  const answer = expense.messages.slice(asked).find((m) => m.kind === 'Answer');
  return (
    <dl className="talk">
      <dt>
        {question.authorName} <time>{formatDateTime(question.sentAt)}</time>
      </dt>
      <dd>
        <q>{question.text}</q>
      </dd>
      <dt>
        {expense.employeeName} {answer && <time>{formatDateTime(answer.sentAt)}</time>}
      </dt>
      <dd>{answer ? <q>{answer.text}</q> : expense.waitsForAnswer ? t('No answer yet') : t('Corrected the expense instead')}</dd>
    </dl>
  );
}
