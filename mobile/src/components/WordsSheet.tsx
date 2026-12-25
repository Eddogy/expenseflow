import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './Button';
import { PlainField } from './FormFields';
import { Sheet } from './Sheet';

const MIN = 5;
const MAX = 300;

interface WordsSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  label: string;
  submit: string;
  busy: boolean;
  /** Why the server did not take it. */
  error?: string;
  onSubmit: (words: string) => void;
}

/** A question, or the reason why an expense comes back: the other person has to understand what to do. */
export function WordsSheet({ open, onClose, title, label, submit, busy, error, onSubmit }: WordsSheetProps) {
  const { t } = useTranslation();
  const [words, setWords] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const send = () => (words.trim().length < MIN ? setTooShort(true) : onSubmit(words.trim()));
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <PlainField
        label={label}
        value={words}
        onChange={(value) => {
          setWords(value);
          setTooShort(false);
        }}
        error={tooShort ? t('Write {{min}} to {{max}} characters.', { min: MIN, max: MAX }) : error}
        input={{ multiline: true, maxLength: MAX, autoFocus: true }}
      />
      <Button title={submit} busy={busy} onPress={send} />
    </Sheet>
  );
}
