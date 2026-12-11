import type { ReactNode } from 'react';

// ============================================================================
// Field.tsx – bendras formos laukas: užrašas, pats laukas, užuomina ir klaida po lauku. Parašytas VIENĄ kartą, kad
// kiekvienoje formoje (išlaida, pardavėjas, registracija) laukai atrodytų ir veiktų vienodai, o prieinamumo atributus
// (aria-*) nereikėtų kartoti ranka. Pats laukas (<input>, <select>…) paduodamas kaip „vaikas-funkcija“ (angl. render prop):
//   <Field label="Pavadinimas" htmlFor="name" required error={errors.name?.message}>
//     {(a11y) => <input {...a11y} className="input" {...register('name')} />}
//   </Field>
// Field „paskolina“ laukui id ir aria-* atributus (a11y) – laukas jų pats nežino, nes nežino, kokia klaida ar užuomina yra šalia.
// ============================================================================

/** Ką Field perduoda pačiam laukui: id ir aria-* atributus, kad ekrano skaitytuvas perskaitytų užrašą, užuominą ir klaidą. */
export interface FieldControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-required'?: boolean;
  'aria-describedby'?: string;
}

interface FieldProps {
  label: string;
  /** Lauko id: susieja <label> su lauku (paspaudus užrašą fokusas pereina į lauką, skaitytuvas užrašą perskaito). */
  htmlFor: string;
  required?: boolean;
  /** Paslėpti raudoną žvaigždutę (aria-required lieka): formose, kuriose privalomi VISI laukai, ji tik triukšmas. */
  hideMark?: boolean;
  /** Klaidos tekstas (jei jo nėra – klaidos nėra). */
  error?: string;
  /** Užuomina po lauku (pvz., „Bent 3 ženklai“); kol rodoma klaida, užuomina slepiama. */
  hint?: ReactNode;
  /** Pats laukas: Field jam duoda id ir aria-* atributus, todėl nė vienas laukas neliks be jų. */
  children: (control: FieldControlProps) => ReactNode;
}

export function Field({ label, htmlFor, required, hideMark, error, hint, children }: FieldProps) {
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;
  const showHint = !!hint && !error;

  const control: FieldControlProps = {
    id: htmlFor,
    'aria-invalid': !!error,
    // Formos su noValidate (patikrą atlieka React Hook Form), todėl HTML atributo „required“ nenaudojame, o
    // privalomumą skaitytuvui praneša aria-required.
    'aria-required': required || undefined,
    // Skaitytuvas perskaito užrašą, o po jo – klaidą (arba užuominą), į kurią rodo aria-describedby
    'aria-describedby': error ? errorId : showHint ? hintId : undefined,
  };

  return (
    <div className="field">
      <label htmlFor={htmlFor} className="field-label">
        {label}
        {/* Žvaigždutė – tik akims (aria-hidden); skaitytuvui privalomumą pasako aria-required */}
        {required && !hideMark && (
          <span className="req" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children(control)}
      {showHint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {/* role="alert" – pasirodžiusią klaidą ekrano skaitytuvas paskelbia pats */}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
