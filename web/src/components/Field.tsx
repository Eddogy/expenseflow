import type { ReactNode } from 'react';

// A form field shared by all forms: label, field, hint and error. The field is given as a function,
// and Field passes it the id and the aria-* attributes:
// <Field label="Name" htmlFor="name" required error={errors.name?.message}>
// {(a11y) => <input {...a11y} className="input" {...register('name')} />}
// </Field>

/** What Field passes to the field: the id and aria-* attributes, so that a screen reader reads the label, the hint and the error. */
export interface FieldControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-required'?: boolean;
  'aria-describedby'?: string;
}

interface FieldProps {
  label: string;
  /** The id of the field: links it with its <label> (a click on the label focuses the field, a screen reader reads it). */
  htmlFor: string;
  required?: boolean;
  /** Hide the red asterisk (aria-required stays): in forms where ALL fields are required it is only noise. */
  hideMark?: boolean;
  /** The text of the error (no text – no error). */
  error?: string;
  /** A hint under the field (e.g. "At least 3 characters"); hidden while an error is shown. */
  hint?: ReactNode;
  /** The field itself: Field gives it the id and aria-* attributes, so no field can be left without them. */
  children: (control: FieldControlProps) => ReactNode;
}

export function Field({ label, htmlFor, required, hideMark, error, hint, children }: FieldProps) {
  const hintId = `${htmlFor}-hint`;
  const errorId = `${htmlFor}-error`;
  const showHint = !!hint && !error;

  const control: FieldControlProps = {
    id: htmlFor,
    'aria-invalid': !!error,
    // The forms use noValidate, so aria-required tells a screen reader that the field is required
    'aria-required': required || undefined,
    'aria-describedby': error ? errorId : showHint ? hintId : undefined,
  };

  return (
    <div className="field">
      <label htmlFor={htmlFor} className="field-label">
        {label}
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
      {/* role="alert": a screen reader announces the error as soon as it appears */}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
