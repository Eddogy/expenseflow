import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { accountsQuery, peopleQuery } from '@/api/queries';

import { FormScreen } from './FormScreen';
import { NotLoaded } from './Page';
import { PersonForm } from './PersonForm';
import { StateMessage } from './StateMessage';

/** A new person, or the data of one who already works here (`id`). */
export function PersonFormScreen({ id, email }: { id?: number; email?: string }) {
  const { t } = useTranslation();
  const people = useQuery(peopleQuery());
  const accounts = useQuery(accountsQuery());
  const person = people.data?.find((p) => p.id === id);
  if (people.data && accounts.data && (id === undefined || person)) return <PersonForm person={person} email={email} people={people.data} accounts={accounts.data} />;
  const error = people.error ?? accounts.error;
  return (
    <FormScreen title={id === undefined ? t('New person') : t('Edit person')} back={t('People')}>
      {error ? (
        <NotLoaded error={error} onRetry={() => void Promise.all([people.refetch(), accounts.refetch()])} />
      ) : (
        people.data && accounts.data && <StateMessage icon="search" title={t('Record not found.')} text={t('It was deleted or does not belong to you.')} />
      )}
    </FormScreen>
  );
}
