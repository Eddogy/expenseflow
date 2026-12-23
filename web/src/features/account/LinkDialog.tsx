import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { copyText } from '../../lib/copy.ts';

/** A link that is shown once, ready to copy. Opens as soon as there is a link. */
export function LinkDialog({ title, text, url, onClose }: { title: string; text: string; url: string; onClose: () => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (url !== '' && dialog.current?.open === false) dialog.current.showModal();
  }, [url]);

  return (
    <dialog ref={dialog} className="confirm-dialog" aria-label={title} onClose={onClose}>
      <form method="dialog">
        <div>
          <p className="confirm-title">{title}</p>
          <p className="confirm-text">{text}</p>
          <input className="input mono" readOnly value={url} aria-label={t('Link')} onFocus={(e) => e.target.select()} />
        </div>
        <div className="confirm-actions">
          <button type="submit" className="button button-second">
            {t('Close')}
          </button>
          <button type="button" className="button button-main" onClick={() => void copyText(url, t('Link copied.'))}>
            {t('Copy')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
