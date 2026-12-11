import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { fold } from '../lib/text.ts';
import { Icon } from './Icon.tsx';

// Sąrašas su paieška (pvz., pardavėjai): rašai „zukauskas“ – randa „Žukauskas“. Valdomas ir klaviatūra.
// Prieinamumas – W3C combobox šablonas: fokusas lieka lauke, paryškintą variantą nurodo aria-activedescendant.
export interface ComboOption {
  value: string;
  label: string;
}

interface ComboboxProps {
  label: string; // užrašas virš lauko
  value: string; // pasirinkto varianto reikšmė; '' – „Visi“
  onChange: (value: string) => void;
  options: readonly ComboOption[];
  allLabel?: string; // pirmo varianto tekstas (numatyta „Visi“)
  id?: string;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

export function Combobox({ label, value, onChange, options, allLabel = 'Visi', id, required = false, invalid = false, describedBy }: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0); // kuris variantas sąraše paryškintas
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const all: ComboOption[] = [{ value: '', label: allLabel }, ...options];
  const selected = all.find((o) => o.value === value) ?? all[0];
  const needle = fold(query.trim());
  const shown = needle === '' ? all : all.filter((o) => o.value !== '' && fold(o.label).includes(needle));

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
    if (option.value !== value) onChange(option.value);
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
      event.preventDefault(); // Enter formoje kitaip „išsiųstų“ formą
      choose(shown[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    // Fokusui išėjus iš lauko sąrašas užsidaro
    <div
      className="combo"
      ref={wrapRef}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget))) setOpen(false);
      }}
    >
      <label className={required || id ? 'field-label combo-label' : undefined}>
        <span>
          {label}
          {/* Privalomumą skaitytuvui pasako aria-required */}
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
          // Uždarytas rodo pasirinktą variantą, atidarytas – tai, ką žmogus rašo
          value={open ? query : selected?.label ?? ''}
          placeholder={selected?.label}
          autoComplete="off"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
          onClick={openList}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={handleKey}
        />
      </label>
      <Icon name="chevronDown" className="combo-icon" />

      {open && (
        // preventDefault – paspaudus variantą fokusas lieka lauke; klaviatūrą valdo laukas
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role
        <ul id={listId} ref={listRef} className="combo-list" role="listbox" aria-label={label} onMouseDown={(event) => event.preventDefault()}>
          {shown.length === 0 ? (
            <li className="combo-empty">Nieko nerasta</li>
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
