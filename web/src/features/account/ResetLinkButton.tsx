import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { showToast } from '../../lib/toast.ts';
import { buildResetUrl } from './resetLink.ts';

/** Administrator: creates a one-time password link and shows it once, ready to copy. */
export function ResetLinkButton({ userId, person }: { userId: string; person: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');

  const create = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/admin/users/{id}/password-reset', { params: { path: { id: userId } } })),
    onSuccess: (link) => {
      setUrl(buildResetUrl(window.location.origin, link));
      dialog.current?.showModal();
    },
    onError: (error) => showToast(`Nuorodos sukurti nepavyko: ${errorMessage(error)}`, 'danger'),
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Nuoroda nukopijuota.');
    } catch {
      showToast('Nukopijuoti nepavyko – pažymėkite nuorodą ir nukopijuokite patys.', 'danger');
    }
  };

  return (
    <>
      <ConfirmButton
        label="Naujas slaptažodis"
        className="btn btn-sm btn-quiet"
        confirmClassName="btn btn-primary"
        confirmLabel="Sukurti nuorodą"
        disabled={create.isPending}
        question={`Sukurti slaptažodžio nuorodą? Paskyra „${person}“ bus atjungta visuose įrenginiuose. Naujo slaptažodžio jūs nematysite.`}
        onConfirm={() => create.mutate()}
      />
      <dialog ref={dialog} className="confirm-dialog" aria-label="Vienkartinė nuoroda" onClose={() => setUrl('')}>
        <form method="dialog">
          <div className="confirm-body">
            <p className="confirm-title">Vienkartinė nuoroda</p>
            <p className="confirm-text">{person} pagal ją susikurs naują slaptažodį. Galioja 24 valandas ir vieną kartą. Uždarius langą jos nebematysite.</p>
            <input className="input mono" readOnly value={url} aria-label="Nuoroda" onFocus={(e) => e.target.select()} />
          </div>
          <div className="confirm-actions">
            <button type="submit" className="btn btn-ghost">
              Uždaryti
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void copy()}>
              Kopijuoti
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
