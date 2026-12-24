import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import type { Invitation } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { Email } from '../../components/Email.tsx';
import { Empty, ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { buildWelcomeUrl } from '../../features/account/resetLink.ts';
import { notJoined } from '../../features/employees/accounts.ts';
import { copyText } from '../../lib/copy.ts';
import { greetingName } from '../../lib/text.ts';

// Invitations for everybody who has no password yet. The links are shown once; a lost one is simply made again.

export function InvitationsPage() {
  const { t } = useTranslation();
  const people = useQuery(employeesQuery());
  const accounts = useQuery(adminUsersQuery());
  const client = useQueryClient();
  const [links, setLinks] = useState<readonly Invitation[]>([]);

  const invite = useMutation({
    mutationFn: (employeeIds: number[]) => unwrap(api.POST('/api/v1/employees/invitations', { body: { employeeIds } })),
    onSuccess: (made) => {
      setLinks(made);
      for (const queryKey of [['admin-users'], ['employees'], ['dashboard']]) void client.invalidateQueries({ queryKey });
    },
  });

  const header = (
    <>
      <BackLink to="/employees">{t('All people')}</BackLink>
      <PageHeader title={t('Invitations')} subtitle={t('Each person gets a link and creates a password. A link works once, for 14 days.')} />
    </>
  );
  if (people.isPending || accounts.isPending) return <>{header}<Loading /></>;
  if (people.isError) return <>{header}<ErrorNotice error={people.error} onRetry={() => void people.refetch()} /></>;
  if (accounts.isError) return <>{header}<ErrorNotice error={accounts.error} onRetry={() => void accounts.refetch()} /></>;

  const waiting = notJoined(people.data, accounts.data);
  if (links.length > 0) return <>{header}<Links links={links} /></>;
  if (waiting.length === 0) return <>{header}<Empty kind="done">{t('Everybody has joined.')}</Empty></>;
  return (
    <>
      {header}
      {invite.isError && (
        <Notice kind="danger" title={t('That did not work')}>
          {errorMessage(invite.error)}
        </Notice>
      )}
      <section className="sheet invitations">
        <div className="invitations-head">
          <h2>{t('{{count}} people have not joined yet', { count: waiting.length })}</h2>
          <button type="button" className="button button-main" disabled={invite.isPending} onClick={() => invite.mutate(waiting.map((p) => p.id))}>
            {invite.isPending ? t('Creating…') : t('Create the links')}
          </button>
        </div>
        <ul className="account-rows">
          {waiting.map((p) => (
            <li key={p.id}>
              <span>
                <Link to={`/employees/${p.id}`}>{p.firstName} {p.lastName}</Link>
                <small>{p.position}, <Email address={p.email} /></small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Links({ links }: { links: readonly Invitation[] }) {
  const { t } = useTranslation();
  const rows = links.map((l) => ({ ...l, url: buildWelcomeUrl(window.location.origin, l) }));
  // The mail program of the administrator opens with a written letter, so the company needs no mail server
  const letter = (row: (typeof rows)[number]) => {
    const subject = encodeURIComponent(t('Your ExpenseFlow account'));
    const lines = [
      t('Hello, {{name}}.', { name: greetingName(row.name) }),
      '',
      t('From now on we give in work expenses with ExpenseFlow. Create your password here:'),
      row.url,
      '',
      t('The link works once, for 14 days.'),
    ];
    const body = encodeURIComponent(lines.join('\r\n'));
    return `mailto:${encodeURIComponent(row.email)}?subject=${subject}&body=${body}`;
  };

  return (
    <section className="sheet invitations">
      <div className="invitations-head">
        <div>
          <h2>{t('Links are ready: {{count}}', { count: rows.length })}</h2>
          <p className="field-hint">{t('They are shown only now. If one gets lost, create new ones.')}</p>
        </div>
        {/* With tabs, so that pasted into Excel it falls into columns */}
        <button type="button" className="button button-second" onClick={() => void copyText(rows.map((r) => `${r.name}\t${r.email}\t${r.url}`).join('\n'), t('All links copied.'))}>
          {t('Copy all')}
        </button>
      </div>
      <ul className="account-rows">
        {rows.map((row) => (
          <li key={row.employeeId}>
            <span>
              {row.name}
              <small><Email address={row.email} /></small>
            </span>
            <span className="invitation-actions">
              <a href={letter(row)} className="button button-second button-small" aria-label={t('Write a letter to {{name}}', { name: row.name })}>
                {t('Write a letter')}
              </a>
              <button type="button" className="button button-second button-small" aria-label={t('Copy the link of {{name}}', { name: row.name })} onClick={() => void copyText(row.url, t('Link copied.'))}>
                {t('Copy')}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
