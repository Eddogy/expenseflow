import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { fold } from '../lib/text.ts';
import { Icon } from './Icon.tsx';

// A list with a search (e.g. vendors): typing "zukauskas" finds "Žukauskas". Works with the keyboard too.
// Accessibility follows the W3C combobox pattern: focus stays in the field, aria-activedescendant points to the highlighted option.
export interface ComboOption {
  value: string;
  label: string;
  search?: string; // more words by which it can be found, e.g. a code
}

interface ComboboxProps {
  label: string; // the label above the field
  value: string; // the value of the chosen option; '' means "All"
  onChange: (value: string) => void;
  options: readonly ComboOption[];
  allLabel?: string; // the text of the first option ("All" by default)
  id?: string;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** What to offer when nothing is found, e.g. to add it. Gets what the person has typed. */
  whenEmpty?: { label: string; onChoose: (query: string) => void };
}

const EMPTY = '\0empty'; // the value of that offer; no real option has it

/** A closed list shows the chosen name, so only what was typed after it is searched for; a deleted letter opens the whole list. */
function typedOver(chosen: string, text: string): string {
  if (text.startsWith(chosen)) return text.slice(chosen.length);
  return chosen.startsWith(text) ? '' : text;
}

export function Combobox({ label, value, onChange, options, allLabel, id, required = false, invalid = false, describedBy, whenEmpty }: ComboboxProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0); // which option of the list is highlighted
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const all: ComboOption[] = [{ value: '', label: allLabel ?? t('All') }, ...options];
  const selected = all.find((o) => o.value === value) ?? all[0];
  const needle = fold(query.trim());
  const matching = needle === '' ? all : all.filter((o) => o.value !== '' && fold(`${o.label} ${o.search ?? ''}`).includes(needle));
  const shown = matching.length === 0 && whenEmpty ? [{ value: EMPTY, label: whenEmpty.label }] : matching;

  // A list that opens under a low field would end below the window
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function openList() {
    if (open) return;
    setQuery('');
    setActive(Math.max(0, all.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(option: ComboOption | undefined) {
    if (option === undefined) return;
    if (option.value === EMPTY) whenEmpty?.onChoose(query.trim());
    else if (option.value !== value) onChange(option.value);
    setOpen(false);
    setQuery('');
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) setActive(Math.min(active + 1, shown.length - 1));
      else openList();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (open) setActive(Math.max(active - 1, 0));
      else openList();
    } else if (event.key === 'Enter' && open) {
      event.preventDefault(); // Otherwise Enter would submit the form
      choose(shown[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    // The list closes when focus leaves the field
    <div
      className="combo"
      ref={wrapRef}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget))) setOpen(false);
      }}
    >
      <label className={required || id ? 'field-label' : undefined}>
        <span>
          {label}
          {/* aria-required tells a screen reader that the field is required */}
          {required && (
            <span className="req" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </span>
        <input
          id={id}
          type="text"
          role="combobox"
          className="input"
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          // Closed, it shows the chosen option; open, it shows what the person is typing
          value={open ? query : selected?.label ?? ''}
          placeholder={selected?.label}
          autoComplete="off"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
          onClick={openList}
          onChange={(event) => {
            setQuery(open ? event.target.value : typedOver(selected?.label ?? '', event.target.value));
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={handleKey}
        />
      </label>
      <Icon name="chevronDown" className="combo-icon" />

      {open && (
        // preventDefault: after a click on an option, focus stays in the field, which handles the keyboard
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role
        <ul id={listId} ref={listRef} className="combo-list" role="listbox" aria-label={label} onMouseDown={(event) => event.preventDefault()}>
          {shown.length === 0 ? (
            <li className="combo-empty">{t('Nothing found')}</li>
          ) : (
            shown.map((option, index) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
              <li
                key={option.value}
                id={`${listId}-${index}`}
                // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role
                role="option"
                aria-selected={option.value === value}
                data-active={index === active}
                className={`combo-option${index === active ? ' is-active' : ''}${option.value === value ? ' is-selected' : ''}`}
                onClick={() => choose(option)}
                onMouseMove={() => setActive(index)}
              >
                {option.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
