import { useRef, type ReactNode } from 'react';

// ============================================================================
// ConfirmButton.tsx – mygtukas su patvirtinimo langu PRIEŠ negrįžtamą veiksmą (trynimą, deaktyvavimą; NF6). Kodėl:
// per klaidą paspaudus „Ištrinti“ įrašas dingtų iškart; langas paprašo dar vieno, sąmoningo paspaudimo.
// Naudojamas HTML elementas <dialog>: naršyklė pati užtemdo foną, įveda fokusą į langą ir uždaro jį Esc klavišu –
// todėl nereikia rašyti nei fokuso valdymo, nei „uždaryti“ kodo (prieinamumas gaunamas nemokamai).
// ============================================================================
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
  // ref – tiesioginė nuoroda į <dialog> elementą, nes jį atidaro ne React, o naršyklės metodas showModal()
  const dialog = useRef<HTMLDialogElement>(null);
  const danger = confirmClassName.includes('btn-danger'); // griaunantis veiksmas – koralinis ženklas ir mygtukas
  // Klausimas „Ištrinti išlaidą #86? Šio veiksmo atšaukti negalima.“ → pavadinimas (iki „?“) ir paaiškinimas (likusi dalis)
  const split = typeof question === 'string' ? question.indexOf('? ') : -1;
  const title = split >= 0 && typeof question === 'string' ? question.slice(0, split + 1) : question;
  const text = split >= 0 && typeof question === 'string' ? question.slice(split + 2) : null;

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} className={danger ? 'confirm-dialog is-danger' : 'confirm-dialog'} aria-label={label}>
        {/* method="dialog" – bet kuris formos mygtukas uždaro langą pats, jokio „setOpen(false)“ nereikia */}
        <form method="dialog">
          {/* Tamsus lapas iš apačios (kaip pranešimai ir žymėjimo juosta): be ženklo – klausimas ir paaiškinimas.
              Ar veiksmas griaunantis, pasako mygtuko spalva (koralinė – trinti, mėtinė – kiti veiksmai). */}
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
