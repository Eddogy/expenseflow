import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';

// A search field: the address changes 250 ms after the last letter.
// When the address changes from outside (filters cleared, "Back"), the field follows it.
export function SearchField({
  value,
  onSearch,
  placeholder,
}: {
  value: string; // the current value in the address
  onSearch: (text: string) => void; // called when the user stops typing
  placeholder: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  // What we sent ourselves, so that a late address does not overwrite a letter that was just typed
  const sent = useRef(value);

  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = text;
      onSearch(text);
    }, 250);
    return () => clearTimeout(timer);
  }, [text, onSearch]);

  return (
    <label className="filter-search">
      {t('Search')}
      <input
        type="search"
        className="input"
        placeholder={placeholder}
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}
