import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface ShortTextProps {
  label: string;
  min: number; // the server checks the length again
  submit: string;
  pending: boolean;
  error?: string | undefined; // what the server answered
  opened?: boolean; // it has just appeared after a click, so the cursor goes into it
  extra?: ReactNode; // another button next to the main one
  onSubmit: (text: string) => void;
}

const MAX = 300;

/** A few words to another person: a field and a button. Used for an answer and for a reason. */
export function ShortText({ label, min, submit, pending, error, opened = false, extra, onSubmit }: ShortTextProps) {
  const { t } = useTranslation();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [tooShort, setTooShort] = useState(false);
  useEffect(() => {
    if (opened) field.current?.focus();
  }, [opened]);
  const problem = tooShort ? t('Write {{min}} to {{max}} characters.', { min, max: MAX }) : error;

  return (
    <form
      className="short-text"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const words = text.trim();
        setTooShort(words.length < min);
        if (words.length < min) field.current?.focus();
        else onSubmit(words);
      }}
    >
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className="input"
        rows={2}
        maxLength={MAX}
        ref={field}
        aria-invalid={problem !== undefined}
        aria-describedby={problem === undefined ? undefined : `${id}-error`}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {problem !== undefined && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {problem}
        </p>
      )}
      <div className="short-text-actions">
        <button type="submit" className="button button-main" disabled={pending}>
          {submit}
        </button>
        {extra}
      </div>
    </form>
  );
}
