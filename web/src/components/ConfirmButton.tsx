import { useTranslation } from 'react-i18next';
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// A button with a confirmation window before an action that cannot be undone. <dialog> itself dims the page and handles focus and Esc.
interface ConfirmButtonProps {
  label: string; // the text of the button, e.g. "Delete"
  question: ReactNode; // the question in the window
  confirmLabel?: string; // the text of the confirm button (the same as label if not given)
  onConfirm: () => void; // what to do when the user confirms
  disabled?: boolean;
  className?: string;
  confirmClassName?: string; // the look of the confirm button: red for deleting, the main one for paying
}

export function ConfirmButton({ label, question, confirmLabel = label, onConfirm, disabled, className = 'button button-danger', confirmClassName = 'button button-danger' }: ConfirmButtonProps) {
  const { t } = useTranslation();
  // <dialog> is opened by the browser's showModal(), so a ref is needed
  const dialog = useRef<HTMLDialogElement>(null);
  // The question is split into a title (up to "?") and an explanation
  const split = typeof question === 'string' ? question.indexOf('? ') : -1;
  const title = split >= 0 && typeof question === 'string' ? question.slice(0, split + 1) : question;
  const text = split >= 0 && typeof question === 'string' ? question.slice(split + 2) : null;

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      {/* Outside the place of the button: the window must not take the font and colours of a receipt, or be a form inside a form */}
      {createPortal(
        <dialog ref={dialog} className="confirm-dialog torn" aria-label={label}>
          {/* method="dialog": any button closes the window */}
          <form method="dialog">
            <div>
              <p className="confirm-title">{title}</p>
              {text && <p className="confirm-text">{text}</p>}
            </div>
            <div className="confirm-actions">
              <button type="submit" className="button button-quiet" value="cancel">
                {t('Cancel')}
              </button>
              <button type="submit" className={confirmClassName} value="confirm" onClick={onConfirm}>
                {confirmLabel}
              </button>
            </div>
          </form>
        </dialog>,
        document.body,
      )}
    </>
  );
}
