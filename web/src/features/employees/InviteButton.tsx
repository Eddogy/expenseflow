import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { Employee } from '../../api/types.ts';
import { showToast } from '../../lib/toast.ts';
import { LinkDialog } from '../account/LinkDialog.tsx';
import { buildWelcomeUrl } from '../account/resetLink.ts';

/** An invitation for one person who has no password yet. */
export function InviteButton({ person, className }: { person: Employee; className: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [url, setUrl] = useState('');
  const invite = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/employees/invitations', { body: { employeeIds: [person.id] } })),
    onSuccess: ([invitation]) => {
      if (invitation) setUrl(buildWelcomeUrl(window.location.origin, invitation));
    },
    onError: (error) => showToast(t('Could not create the link: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  return (
    <>
      <button type="button" className={className} disabled={invite.isPending} onClick={() => invite.mutate()}>
        {t('Create an invitation')}
      </button>
      <LinkDialog
        title={t('Invitation')}
        text={t('Send this link to {{person}}. It works once, for 14 days. A new invitation cancels this one.', { person: `${person.firstName} ${person.lastName}` })}
        url={url}
        onClose={() => {
          setUrl('');
          // Only now: refreshed earlier, the page would replace this button together with the open window
          for (const queryKey of [['admin-users'], ['employees'], ['dashboard']]) void client.invalidateQueries({ queryKey });
        }}
      />
    </>
  );
}
