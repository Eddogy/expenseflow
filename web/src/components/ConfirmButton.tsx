import { useRef, type ReactNode } from 'react';

// Mygtukas su patvirtinimo langu prieš negrįžtamą veiksmą (NF6). <dialog> pats užtemdo foną, valdo fokusą ir Esc.
interface ConfirmButtonProps {
  label: string; // mygtuko tekstas, pvz., „Ištrinti“
  question: ReactNode; // klausimas lange
  confirmLabel?: string; // patvirtinimo mygtuko tekstas (jei nenurodytas – toks pat kaip label)
  onConfirm: () => void; // ką daryti, kai naudotojas patvirtino
  disabled?: boolean;
  className?: string;
  confirmClassName?: string; // patvirtinimo mygtuko išvaizda: trynimui – raudonas, apmokėjimui – pagrindinis
}

export function ConfirmButton({ label, question, confirmLabel = label, onConfirm, disabled, className = 'btn btn-danger', confirmClassName = 'btn btn-danger' }: ConfirmButtonProps) {
  // <dialog> atidaro naršyklės metodas showModal(), todėl reikia ref
  const dialog = useRef<HTMLDialogElement>(null);
  const danger = confirmClassName.includes('btn-danger'); // griaunantis veiksmas – koralinis ženklas ir mygtukas
  // Klausimas skaidomas į pavadinimą (iki „?“) ir paaiškinimą
  const split = typeof question === 'string' ? question.indexOf('? ') : -1;
  const title = split >= 0 && typeof question === 'string' ? question.slice(0, split + 1) : question;
  const text = split >= 0 && typeof question === 'string' ? question.slice(split + 2) : null;

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} className={danger ? 'confirm-dialog is-danger' : 'confirm-dialog'} aria-label={label}>
        {/* method="dialog" – bet kuris mygtukas uždaro langą */}
        <form method="dialog">
          {/* Griaunantį veiksmą rodo mygtuko spalva (koralinė – trinti) */}
          <div className="confirm-body">
            <p className="confirm-title">{title}</p>
            {text && <p className="confirm-text">{text}</p>}
          </div>
          <div className="confirm-actions">
            <button type="submit" className="btn btn-quiet" value="cancel">
              Atšaukti
            </button>
            <button type="submit" className={confirmClassName} value="confirm" onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
