// A new expense: it is created first, then the photo is uploaded. Without a connection both wait on the phone.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, unwrap } from '@/api/client';
import { errorMessage, isNetworkError } from '@/api/errors';
import { expenseFormQuery, refreshExpenses } from '@/api/queries';
import type { ExpenseFormLookups, ExpenseRequest } from '@/api/types';
import { uploadReceipt, type ReceiptPhoto } from '@/api/upload';
import { IconButton } from '@/components/Button';
import { ExpenseForm } from '@/components/ExpenseForm';
import { useFeedback } from '@/components/Feedback';
import { FormScreen } from '@/components/FormScreen';
import { Notice } from '@/components/Notice';
import { useGoBack } from '@/components/PageHeader';
import { StateMessage } from '@/components/StateMessage';
import { emptyExpenseForm, expenseFormFrom } from '@/lib/expenseForm';
import { formatMoney, todayLt } from '@/lib/format';
import { keepForLater, removeWaiting, waitingExpenses } from '@/offline/outbox';
import { fixed } from '@/theme';

export default function NewExpenseScreen() {
  const { t } = useTranslation();
  const lookups = useQuery(expenseFormQuery());
  if (lookups.data) return <NewExpense lookups={lookups.data} />;
  return (
    <FormScreen title={t('New expense')} back={t('My expenses')}>
      {lookups.isError && (
        <StateMessage
          icon={isNetworkError(lookups.error) ? 'offline' : 'alert'}
          title={isNetworkError(lookups.error) ? t('No connection') : t('Could not load the form')}
          text={errorMessage(lookups.error)}
          onRetry={() => void lookups.refetch()}
        />
      )}
    </FormScreen>
  );
}

/** Takes the place of the form, so that nothing asks whether to leave it. */
function Leave() {
  const goBack = useGoBack();
  useEffect(goBack, []); // eslint-disable-line react-hooks/exhaustive-deps -- once
  return null;
}

function NewExpense({ lookups }: { lookups: ExpenseFormLookups }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const goBack = useGoBack();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ photo?: string; waiting?: string }>();
  const [today] = useState(todayLt);
  const [deleted, setDeleted] = useState(false);
  // An expense that was submitted without a connection and is opened again, e.g. because the server refused it
  const [waiting] = useState(() => waitingExpenses().find((e) => e.key === params.waiting));

  async function submit(request: ExpenseRequest, photo: ReceiptPhoto | null, vendorName: string) {
    if (waiting && !waitingExpenses().some((e) => e.key === waiting.key)) {
      toast(t('This expense has just been sent.'));
      return goBack();
    }
    const later = (createdId: number | null) => {
      keepForLater({ request, vendorName, photo, createdId });
      if (waiting) removeWaiting(waiting.key);
    };

    let created;
    try {
      created = await unwrap(api.POST('/api/v1/expenses', { body: request }));
    } catch (error) {
      if (!isNetworkError(error)) throw error; // the form shows what is wrong
      later(null);
      toast(t('No connection. The expense is saved on the phone and will be sent by itself.'));
      return goBack();
    }

    // From here the expense exists, so whatever happens with the photo, it must not be created again
    let message = t('Expense #{{id}} ({{amount}}) is submitted to your manager.', { id: created.id, amount: formatMoney(created.amount) });
    let failed = false;
    try {
      if (photo) await uploadReceipt(created.id, photo);
      if (waiting) removeWaiting(waiting.key);
    } catch (error) {
      if (isNetworkError(error)) {
        later(created.id);
        message = t('The expense is submitted. The photo will be sent when the connection is back.');
      } else {
        if (waiting) removeWaiting(waiting.key);
        message = t('The expense is submitted, but the photo was not accepted: {{e}}', { e: errorMessage(error) });
        failed = true;
      }
    }
    toast(message, failed ? 'danger' : 'success');
    void refreshExpenses(client);
    goBack();
  }

  async function remove() {
    if (!waiting) return;
    const sure = await confirm({ title: t('Delete this expense?'), text: t('It is only on this phone and was never sent.'), confirmLabel: t('Delete'), danger: true });
    if (!sure) return;
    removeWaiting(waiting.key);
    setDeleted(true);
  }

  if (deleted) return <Leave />;

  return (
    <ExpenseForm
      title={t('New expense')}
      back={t('My expenses')}
      actions={waiting && <IconButton icon="trash" size={21} label={t('Delete')} color={fixed.nightText} onPress={() => void remove()} />}
      note={waiting?.problem && <Notice text={waiting.problem} />}
      lookups={lookups}
      defaultValues={waiting ? expenseFormFrom(waiting.request) : emptyExpenseForm(today)}
      today={today}
      submitTitle={t('Submit expense')}
      withPhoto
      initialPhoto={waiting ? waiting.photo : params.photo ? { uri: params.photo, recognition: null } : null}
      onSubmit={submit}
    />
  );
}
