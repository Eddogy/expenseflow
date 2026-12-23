import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { tripFormQuery } from '../../api/queries.ts';
import type { TripRequest } from '../../api/types.ts';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseKind } from '../../features/expenses/ExpenseKind.tsx';
import { TripForm } from '../../features/trips/TripForm.tsx';
import { emptyTripForm } from '../../features/trips/tripFormValues.ts';
import { todayLt } from '../../lib/dates.ts';

// A new per diem. After submitting it is an expense like any other: the same approval and payment.
export function NewTripPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const lookups = useQuery(tripFormQuery());

  const create = useMutation({
    mutationFn: (body: TripRequest) => unwrap(api.POST('/api/v1/trips', { body })),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void navigate(`/expenses/${created.id}`, { state: { flash: t('Expense #{{id}} is submitted to your manager.', { id: created.id }) } });
    },
  });

  return (
    <>
      <PageHeader title={t('New expense')} actions={<ExpenseKind />} />
      {lookups.isPending ? (
        <Loading />
      ) : lookups.isError ? (
        <ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} />
      ) : (
        <TripForm
          defaultValues={emptyTripForm}
          lookups={lookups.data}
          today={todayLt()}
          originalDate={null}
          submitLabel={t('Submit')}
          cancelTo="/expenses"
          onSubmit={(request) => create.mutateAsync(request)}
        />
      )}
    </>
  );
}
