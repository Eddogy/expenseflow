import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { showToast } from '../../lib/toast.ts';
import { LinkDialog } from './LinkDialog.tsx';
import { buildResetUrl } from './resetLink.ts';

/** Administrator: creates a one-time password link and shows it once, ready to copy. */
export function ResetLinkButton({ userId, person }: { userId: string; person: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');

  const create = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/admin/users/{id}/password-reset', { params: { path: { id: userId } } })),
    onSuccess: (link) => setUrl(buildResetUrl(window.location.origin, link)),
    onError: (error) => showToast(t('Could not create the link: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  return (
    <>
      <ConfirmButton
        label={t('New password')}
        className="button button-small button-quiet"
        confirmClassName="button button-main"
        confirmLabel={t('Create the link')}
        disabled={create.isPending}
        question={t('Create a password link? The account "{{person}}" is signed out on all devices. You will not see the new password.', { person })}
        onConfirm={() => create.mutate()}
      />
      <LinkDialog
        title={t('One-time link')}
        text={t('{{person}} sets a new password with it. It works once, within 24 hours. After you close this window it is not shown again.', { person })}
        url={url}
        onClose={() => setUrl('')}
      />
    </>
  );
}
