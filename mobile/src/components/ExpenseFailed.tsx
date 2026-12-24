import { useTranslation } from 'react-i18next';

import { ApiError, errorMessage, isNetworkError } from '@/api/errors';

import { StateMessage } from './StateMessage';

/** The expense did not open: it is gone, there is no connection, or something else happened. */
export function ExpenseFailed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useTranslation();
  if (error instanceof ApiError && error.status === 404) {
    return <StateMessage icon="search" title={t('Expense not found')} text={t('It was deleted or does not belong to you.')} />;
  }
  const offline = isNetworkError(error);
  return <StateMessage icon={offline ? 'offline' : 'alert'} title={offline ? t('No connection') : t('Could not load the expense')} text={errorMessage(error)} onRetry={onRetry} />;
}
