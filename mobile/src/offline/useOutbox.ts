import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { refreshExpenses } from '@/api/queries';
import { useFeedback } from '@/components/Feedback';

import { onOutboxChange, sendWaiting, waitingExpenses } from './outbox';

const TRY_EVERY_MS = 15_000;

export const useWaitingExpenses = () => useSyncExternalStore(onOutboxChange, waitingExpenses);

/** Sends what waits: when the app opens, when the person comes back to it, and every 15 seconds while it is open. */
export function useOutboxSending(): () => Promise<void> {
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const hasWork = useWaitingExpenses().some((e) => e.problem === null);

  const send = useCallback(async () => {
    const { sent, withoutPhoto } = await sendWaiting();
    if (sent === 0) return;
    toast(
      withoutPhoto.length > 0
        ? t('Expense #{{id}} is sent, but the photo was not accepted. Add the document again.', { id: withoutPhoto[0] })
        : t('The connection is back: the waiting expenses are sent.'),
      withoutPhoto.length > 0 ? 'danger' : 'success',
    );
    await refreshExpenses(client);
  }, [t, toast, client]);

  useEffect(() => {
    if (!hasWork) return;
    void send();
    const timer = setInterval(() => void send(), TRY_EVERY_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void send();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [hasWork, send]);
  return send;
}
