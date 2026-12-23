import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { showToast } from '../../lib/toast.ts';
import { buildResetUrl } from './resetLink.ts';

/** Administrator: creates a one-time password link and shows it once, ready to copy. */
export function ResetLinkButton({ userId, person }: { userId: string; person: string }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');

  const create = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/admin/users/{id}/password-reset', { params: { path: { id: userId } } })),
    onSuccess: (link) => {
      setUrl(buildResetUrl(window.location.origin, link));
      dialog.current?.showModal();
    },
    onError: (error) => showToast(t('Could not create the link: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(t('Link copied.'));
    } catch {
      showToast(t('Could not copy. Select the link and copy it yourself.'), 'danger');
    }
  };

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
      <dialog ref={dialog} className="confirm-dialog" aria-label={t('One-time link')} onClose={() => setUrl('')}>
        <form method="dialog">
          <div className="confirm-body">
            <p className="confirm-title">{t('One-time link')}</p>
            <p className="confirm-text">{t('{{person}} sets a new password with it. It works once, within 24 hours. After you close this window it is not shown again.', { person })}</p>
            <input className="input mono" readOnly value={url} aria-label={t('Link')} onFocus={(e) => e.target.select()} />
          </div>
          <div className="confirm-actions">
            <button type="submit" className="button button-second">
              {t('Close')}
            </button>
            <button type="button" className="button button-main" onClick={() => void copy()}>
              {t('Copy')}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
