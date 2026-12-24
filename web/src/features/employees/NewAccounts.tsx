import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { AdminUser, Employee } from '../../api/types.ts';
import { personOf } from './accounts.ts';
import { Email } from '../../components/Email.tsx';

/** People who have registered and cannot do anything yet. They are above the list, because they wait for the administrator. */
export function NewAccounts({ accounts, people }: { accounts: readonly AdminUser[]; people: readonly Employee[] }) {
  const { t } = useTranslation();
  if (accounts.length === 0) return null;
  return (
    <section className="new-accounts" aria-labelledby="new-accounts-title">
      <h2 id="new-accounts-title">{t('Waiting for activation')}</h2>
      <ul className="sheet account-rows">
        {accounts.map((account) => {
          const person = personOf(account, people);
          return (
            <li key={account.id}>
              <span>
                <Email address={account.email} />
                <small>{person ? `${person.firstName} ${person.lastName}, ${person.position}` : t('There is no employee record with this email yet.')}</small>
              </span>
              {person ? (
                <Link to={`/employees/${person.id}`} className="button button-main button-small">
                  {t('Give rights')}
                </Link>
              ) : (
                // The email goes with the state and not in the address, so it does not stay in the history of the browser
                <Link to="/employees/new" state={{ email: account.email }} className="button button-second button-small">
                  {t('Create an employee record')}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
