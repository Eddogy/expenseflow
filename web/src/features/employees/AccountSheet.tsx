import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery } from '../../api/queries.ts';
import type { AdminUser, Employee } from '../../api/types.ts';
import { useAuth } from '../../auth/useAuth.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { showToast } from '../../lib/toast.ts';
import { ResetLinkButton } from '../account/ResetLinkButton.tsx';
import { accountOf, isWaiting } from './accounts.ts';
import { InviteButton } from './InviteButton.tsx';
import { RightsFields } from './RightsFields.tsx';
import { rightsLabel, rightsOf, rolesFor, sameRights, type Rights } from './rights.ts';

// How this person signs in and what they may do. The server checks every rule again.

export function AccountSheet({ person, team }: { person: Employee; team: number }) {
  const { t } = useTranslation();
  const accounts = useQuery(adminUsersQuery());
  const { user: me } = useAuth();
  const account = accounts.data && accountOf(person, accounts.data);

  return (
    <section className="sheet account-sheet" aria-labelledby="account-title">
      <h2 id="account-title">{t('Sign-in and rights')}</h2>
      {accounts.isPending ? (
        <Loading />
      ) : accounts.isError ? (
        <ErrorNotice error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : !person.isActive ? (
        <p>{t('An inactive person cannot sign in.')}</p>
      ) : account === undefined ? (
        <>
          <p>{t('No account yet. With an invitation {{name}} creates a password and can sign in at once.', { name: person.firstName })}</p>
          <InviteButton person={person} className="button button-main" />
        </>
      ) : account.id === me?.userId ? (
        <>
          <p>{t('Your rights: {{rights}}. Another administrator changes them, so that nobody gives rights to themselves.', { rights: rightsLabel(account.roles) })}</p>
          <Link to="/password">{t('Change your password')}</Link>
        </>
      ) : (
        // key: after saving, the form starts again from what the server has
        <AccountForm key={`${account.id} ${account.roles.join()}`} person={person} account={account} team={team} />
      )}
    </section>
  );
}

function AccountForm({ person, account, team }: { person: Employee; account: AdminUser; team: number }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const saved = rightsOf(account.roles);
  const [rights, setRights] = useState<Rights>(saved);
  const waiting = isWaiting(account);

  const save = useMutation({
    mutationFn: async () => {
      const path = { id: account.id };
      // A new account is first linked with the person: the server gives no rights to an account of nobody
      if (account.employeeId === null) await ensureOk(api.PUT('/api/v1/admin/users/{id}/employee', { params: { path }, body: { employeeId: person.id } }));
      await ensureOk(api.PUT('/api/v1/admin/users/{id}/roles', { params: { path }, body: { roles: rolesFor(rights) } }));
    },
    onSuccess: async () => {
      showToast(waiting ? t('{{name}} can sign in now.', { name: person.firstName }) : t('Rights saved. They start to work within a minute.'));
      await Promise.all([['admin-users'], ['employees'], ['dashboard']].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });

  return (
    <>
      {save.isError && (
        <Notice kind="danger" title={t('Could not save')}>
          {errorMessage(save.error)}
        </Notice>
      )}
      {/* No mail server, so nothing has proved yet that the email belongs to whoever typed it */}
      {waiting && <p>{t('A new account is waiting. Ask the person whether they really registered, then choose the rights and activate it.')}</p>}
      {!account.hasJoined && <p>{t('Invited, but has not created a password yet. If the link is lost, create a new one.')}</p>}
      {account.isLockedOut && <p>{t('Locked for a short time after several wrong passwords.')}</p>}
      <form
        id="rights-form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <RightsFields value={rights} onChange={setRights} team={saved.manager ? team : 0} />
      </form>
      {/* The buttons are outside the form: the window of the password link has a form of its own */}
      <div className="account-actions">
        <button type="submit" form="rights-form" className="button button-main" disabled={save.isPending || (!waiting && sameRights(rights, saved))}>
          {waiting ? t('Activate') : t('Save the rights')}
        </button>
        {!account.hasJoined ? (
          <InviteButton person={person} className="button button-second" />
        ) : (
          !waiting && <ResetLinkButton userId={account.id} person={`${person.firstName} ${person.lastName}`} />
        )}
      </div>
    </>
  );
}
