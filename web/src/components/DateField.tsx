import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addDays, addMonths, dayLabel, daysInMonth, monthTitle, parseIso, toIso, todayLt, weekdayIndex, weekdayNames } from '../lib/dates.ts';
import { useMediaQuery } from '../lib/useMediaQuery.ts';
import { Icon } from './Icon.tsx';

// A date field with our own calendar (yyyy-MM-dd, weeks start on Monday).
// Not <input type="date">: the browser picks its format and language, so an English browser would show an American date.
interface DateFieldProps {
  value: string; // "yyyy-MM-dd" or "" (no date chosen)
  onChange: (value: string) => void;
  label: string; // the label above the field (e.g. "From"); the component draws the <label> itself, so a page does not have to
  min?: string; // earlier days are marked as not available (shown, but they cannot be chosen)
  max?: string;
  invalid?: boolean;
  required?: boolean; // a required field: a red asterisk, as in Field
}

export function DateField({ value, onChange, label, min, max, invalid, required }: DateFieldProps) {
  const { t } = useTranslation();
  // draft is what is in the field (it may be unfinished); value is only a real date
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [open, setOpen] = useState(false);
  const [focusIso, setFocusIso] = useState(() => (parseIso(value) ? value : todayLt()));
  const [today, setToday] = useState('');
  const [alignRight, setAlignRight] = useState(false); // align the calendar to the right edge of the field
  const outOfRange = (iso: string) => (min !== undefined && min !== '' && iso < min) || (max !== undefined && max !== '' && iso > max);

  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false); // move focus to the active day after the next paint (when moving with the keyboard)
  const dialogId = useId();
  const hintId = useId();
  // On a phone the keyboard would cover the calendar, so the date is chosen in the calendar
  const touch = useMediaQuery('(pointer: coarse)');

  // The page changed the value: update the field, but do not touch text that is being typed
  const implied = parseIso(draft) ? draft : '';
  if (value !== seen) {
    setSeen(value);
    if (value !== implied) setDraft(value);
  }

  // If the calendar went over the right edge of the screen, align it to the right (before painting, so that it does not jump)
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const popup = popupRef.current;
    if (!open || !wrap || !popup) return;
    setAlignRight(wrap.getBoundingClientRect().left + popup.offsetWidth > document.documentElement.clientWidth - 8);
    popup.scrollIntoView({ block: 'nearest' }); // under a low field it would end below the window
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

  // We add the dashes (20261119 → 2026-11-19); the page is told only about a real date
  function handleInput(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    const text =
      digits.length > 6 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}` : digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
    setDraft(text);
    const next = parseIso(text) ? text : '';
    if (next !== value) onChange(next);
    if (next !== '') setFocusIso(next); // an open calendar moves to the month that was typed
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
    // When focus leaves, the calendar closes and unfinished text returns to the last real date
    <div
      className="date-field"
      ref={wrapRef}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget)) return;
        setOpen(false);
        setDraft(value);
      }}
    >
      {/* the label covers only its text and the field, so that a screen reader does not read the whole calendar */}
      <label>
        <span className="date-field-label">
          {label}
          {required && (
            <span className="req" aria-hidden="true">
              {' '}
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
        {t('Date as yyyy-mm-dd. Arrow down opens the calendar.')}
      </span>
      <Icon name="calendar" className="date-field-icon" />

      {open && view !== null && (
        // preventDefault: after a click in the calendar, focus stays in the field (otherwise Safari would close it)
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          id={dialogId}
          ref={popupRef}
          className={alignRight ? 'date-popup is-right' : 'date-popup'}
          role="dialog"
          aria-label={t('{{label}}: choose a date', { label })}
          onKeyDown={handlePopupKey}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="date-head">
            <button type="button" className="date-nav" aria-label={t('Previous year')} onClick={() => setFocusIso(addMonths(focusIso, -12))}>
              <Icon name="chevronsLeft" />
            </button>
            <button type="button" className="date-nav" aria-label={t('Previous month')} onClick={() => setFocusIso(addMonths(focusIso, -1))}>
              <Icon name="chevronLeft" />
            </button>
            <span className="date-title" aria-live="polite">
              {monthTitle(focusIso)}
            </span>
            <button type="button" className="date-nav" aria-label={t('Next month')} onClick={() => setFocusIso(addMonths(focusIso, 1))}>
              <Icon name="chevronRight" />
            </button>
            <button type="button" className="date-nav" aria-label={t('Next year')} onClick={() => setFocusIso(addMonths(focusIso, 12))}>
              <Icon name="chevronsRight" />
            </button>
          </div>

          <div className="date-weekdays" aria-hidden="true">
            {weekdayNames().map((name) => (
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
                // Tab reaches only the active day, the arrows reach the others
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
            {/* "Today" follows the same min / max limits */}
            <button type="button" className="date-link" disabled={outOfRange(today)} onClick={() => choose(today)}>
              {t('Today')}
            </button>
            {value !== '' && (
              <button type="button" className="date-link" onClick={() => choose('')}>
                {t('Clear')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
