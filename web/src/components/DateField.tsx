import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, addMonths, dayLabel, daysInMonth, monthTitle, parseIso, toIso, todayLt, weekdayIndex, weekdayNames } from '../lib/dates.ts';
import { useMediaQuery } from '../lib/useMediaQuery.ts';
import { Icon } from './Icon.tsx';

// Datos laukas su lietuvišku kalendoriumi (yyyy-MM-dd, savaitė nuo pirmadienio).
// Ne <input type="date">: jo formatą ir kalbą parenka naršyklė, todėl angliška naršyklė rodytų amerikietišką datą.
interface DateFieldProps {
  value: string; // „yyyy-MM-dd“ arba „“ (data nepasirinkta)
  onChange: (value: string) => void;
  label: string; // užrašas virš lauko (pvz., „Nuo“); komponentas pats nupiešia <label>, todėl puslapiui jo apgaubti nereikia
  min?: string; // ankstesnės dienos pažymimos kaip negalimos (rodoma, bet pasirinkti negalima)
  max?: string;
  invalid?: boolean;
  required?: boolean; // privalomas laukas – raudona žvaigždutė, kaip Field
}

const WEEKDAYS = weekdayNames();

export function DateField({ value, onChange, label, min, max, invalid, required }: DateFieldProps) {
  // draft – tai, kas lauke (gali būti nebaigta); value – tik tikra data
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [open, setOpen] = useState(false);
  const [focusIso, setFocusIso] = useState(() => (parseIso(value) ? value : todayLt()));
  const [today, setToday] = useState('');
  const [alignRight, setAlignRight] = useState(false); // kalendorių lygiuoti pagal dešinį lauko kraštą
  const outOfRange = (iso: string) => (min !== undefined && min !== '' && iso < min) || (max !== undefined && max !== '' && iso > max);

  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false); // ar po kito piešimo fokusą perkelti ant aktyvios dienos (judant klaviatūra)
  const dialogId = useId();
  const hintId = useId();
  // Telefone klaviatūra uždengtų kalendorių – data renkama kalendoriuje
  const touch = useMediaQuery('(pointer: coarse)');

  // Puslapis pakeitė reikšmę – atnaujiname lauką, bet nerašomo teksto nelečiame
  const implied = parseIso(draft) ? draft : '';
  if (value !== seen) {
    setSeen(value);
    if (value !== implied) setDraft(value);
  }

  // Jei kalendorius išlįstų už ekrano dešinėje – lygiuojame pagal dešinį kraštą (prieš piešiant, kad nešokinėtų)
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const popup = popupRef.current;
    if (!open || !wrap || !popup) return;
    setAlignRight(wrap.getBoundingClientRect().left + popup.offsetWidth > document.documentElement.clientWidth - 8);
  }, [open]);

  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popupRef.current?.querySelector<HTMLElement>(`[data-iso="${focusIso}"]`)?.focus();
  }, [open, focusIso]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function openCalendar(focusIntoGrid: boolean) {
    setFocusIso(parseIso(value) ? value : todayLt());
    setToday(todayLt());
    moveFocus.current = focusIntoGrid;
    setOpen(true);
  }

  function choose(iso: string) {
    setDraft(iso);
    if (iso !== value) onChange(iso);
    setOpen(false);
    inputRef.current?.focus();
  }

  // Brūkšnelius įdedame patys (20261119 → 2026-11-19); puslapiui pranešame tik tikrą datą
  function handleInput(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    const text =
      digits.length > 6 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}` : digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
    setDraft(text);
    const next = parseIso(text) ? text : '';
    if (next !== value) onChange(next);
    if (next !== '') setFocusIso(next); // atidarytas kalendorius pereina į įrašytą mėnesį
  }

  function handleInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) popupRef.current?.querySelector<HTMLElement>(`[data-iso="${focusIso}"]`)?.focus();
      else openCalendar(true);
    } else if ((event.key === 'Escape' || event.key === 'Enter') && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  function handlePopupKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      inputRef.current?.focus();
      return;
    }
    const focused = parseIso(focusIso);
    if (!focused || !(event.target instanceof HTMLElement) || !event.target.dataset.iso) return;
    const week = weekdayIndex(focused);
    let next: string | null = null;
    switch (event.key) {
      case 'ArrowLeft':
        next = addDays(focusIso, -1);
        break;
      case 'ArrowRight':
        next = addDays(focusIso, 1);
        break;
      case 'ArrowUp':
        next = addDays(focusIso, -7);
        break;
      case 'ArrowDown':
        next = addDays(focusIso, 7);
        break;
      case 'Home':
        next = addDays(focusIso, -week);
        break;
      case 'End':
        next = addDays(focusIso, 6 - week);
        break;
      case 'PageUp':
        next = addMonths(focusIso, event.shiftKey ? -12 : -1);
        break;
      case 'PageDown':
        next = addMonths(focusIso, event.shiftKey ? 12 : 1);
        break;
    }
    if (next === null) return;
    event.preventDefault();
    moveFocus.current = true;
    setFocusIso(next);
  }

  const view = parseIso(focusIso);

  return (
    // Fokusui išėjus iš lauko kalendorius užsidaro, nebaigtas tekstas grįžta į paskutinę tikrą datą
    <div
      className="date-field"
      ref={wrapRef}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget)) return;
        setOpen(false);
        setDraft(value);
      }}
    >
      {/* label apgaubia tik užrašą ir lauką – kad skaitytuvas neperskaitytų viso kalendoriaus */}
      <label>
        <span className="date-field-label">
          {label}
          {required && (
            <span className="req" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </span>
        <input
          ref={inputRef}
          type="text"
          className="input"
          value={draft}
          placeholder="yyyy-mm-dd"
          maxLength={10}
          autoComplete="off"
          inputMode={touch ? 'none' : 'numeric'}
          aria-describedby={hintId}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          onChange={(event) => handleInput(event.target.value)}
          onClick={() => {
            if (!open) openCalendar(false);
          }}
          onKeyDown={handleInputKey}
        />
      </label>
      <span id={hintId} className="visually-hidden">
        Data formatu yyyy-mm-dd. Rodyklė žemyn atidaro kalendorių.
      </span>
      <Icon name="calendar" className="date-field-icon" />

      {open && view !== null && (
        // preventDefault – paspaudus kalendoriuje fokusas lieka lauke (kitaip Safari jį uždarytų)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          id={dialogId}
          ref={popupRef}
          className={alignRight ? 'date-popup is-right' : 'date-popup'}
          role="dialog"
          aria-label={`${label}: datos pasirinkimas`}
          onKeyDown={handlePopupKey}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="date-head">
            <button type="button" className="date-nav" aria-label="Ankstesni metai" onClick={() => setFocusIso(addMonths(focusIso, -12))}>
              «
            </button>
            <button type="button" className="date-nav" aria-label="Ankstesnis mėnuo" onClick={() => setFocusIso(addMonths(focusIso, -1))}>
              ‹
            </button>
            <span className="date-title" aria-live="polite">
              {monthTitle(focusIso)}
            </span>
            <button type="button" className="date-nav" aria-label="Kitas mėnuo" onClick={() => setFocusIso(addMonths(focusIso, 1))}>
              ›
            </button>
            <button type="button" className="date-nav" aria-label="Kiti metai" onClick={() => setFocusIso(addMonths(focusIso, 12))}>
              »
            </button>
          </div>

          <div className="date-weekdays" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>

          <div className="date-grid">
            {Array.from({ length: weekdayIndex({ ...view, day: 1 }) }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysInMonth(view.year, view.month) }, (_, i) => {
              const iso = toIso({ year: view.year, month: view.month, day: i + 1 });
              const selected = iso === value;
              const off = outOfRange(iso);
              return (
                // Tab patenka tik ant aktyvios dienos, kitos – rodyklėmis
                <button
                  key={iso}
                  type="button"
                  data-iso={iso}
                  className={`date-day${selected ? ' is-selected' : ''}${iso === today ? ' is-today' : ''}${off ? ' is-off' : ''}`}
                  tabIndex={iso === focusIso ? 0 : -1}
                  aria-label={dayLabel(iso)}
                  aria-pressed={selected}
                  aria-current={iso === today ? 'date' : undefined}
                  aria-disabled={off || undefined}
                  onClick={() => {
                    if (!off) choose(iso);
                  }}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <div className="date-foot">
            {/* „Šiandien“ – tų pačių min / max ribų */}
            <button type="button" className="date-link" disabled={outOfRange(today)} onClick={() => choose(today)}>
              Šiandien
            </button>
            {value !== '' && (
              <button type="button" className="date-link" onClick={() => choose('')}>
                Išvalyti
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
