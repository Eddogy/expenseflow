import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, addMonths, dayLabel, daysInMonth, monthTitle, parseIso, toIso, todayLt, weekdayIndex, weekdayNames } from '../lib/dates.ts';
import { useMediaQuery } from '../lib/useMediaQuery.ts';
import { Icon } from './Icon.tsx';

// ============================================================================
// DateField.tsx – datos laukas su lietuvišku kalendoriumi. Kodėl ne paprastas <input type="date">:
//  • jo užrašą („mm / dd / yyyy“), mėnesių ir dienų pavadinimus parenka naršyklė pagal SAVO kalbą – mūsų CSS ar `lang`
//    to pakeisti negali, todėl lietuvis su anglišku Chrome ar Firefox matytų amerikietišką datą ir anglišką kalendorių;
//  • kalendorius atsidaro tik paspaudus mažą ikoną, o ne paspaudus patį lauką.
// Čia: laukas visada „yyyy-mm-dd“ (kaip duomenyse), kalendorius lietuviškai (savaitė nuo pirmadienio) ir atsidaro
// paspaudus bet kurią lauko vietą. Galima ir rašyti (brūkšneliai įdedami patys), ir rinktis klaviatūra:
// ↓ atidaro kalendorių, rodyklės judina dieną, PageUp/PageDown – mėnesį, Esc uždaro.
// Reikšmė visada tekstas „yyyy-MM-dd“ arba tuščias – taip ji ir rašoma į adresą bei siunčiama serveriui.
// ============================================================================
interface DateFieldProps {
  value: string; // „yyyy-MM-dd“ arba „“ (data nepasirinkta)
  onChange: (value: string) => void;
  label: string; // užrašas virš lauko (pvz., „Nuo“); komponentas pats nupiešia <label>, todėl puslapiui jo apgaubti nereikia
  min?: string; // ankstesnės dienos pažymimos kaip negalimos (rodoma, bet pasirinkti negalima)
  max?: string;
  invalid?: boolean;
  required?: boolean; // privalomas laukas – raudona žvaigždutė, kaip Field
}

// Savaitės dienų santrumpos skaičiuojamos vieną kartą, ne kiekvieną perpiešimą
const WEEKDAYS = weekdayNames();

export function DateField({ value, onChange, label, min, max, invalid, required }: DateFieldProps) {
  // draft – tai, ką žmogus mato lauke (gali būti nebaigta „2026-1“); value – tik tikra data, kurią žino puslapis
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [open, setOpen] = useState(false);
  // focusIso – kuri diena kalendoriuje „aktyvi“ (iš jos išvedamas ir rodomas mėnuo); today – kad piešimas būtų „švarus“
  const [focusIso, setFocusIso] = useState(() => (parseIso(value) ? value : todayLt()));
  const [today, setToday] = useState('');
  const [alignRight, setAlignRight] = useState(false); // kalendorių lygiuoti pagal dešinį lauko kraštą
  // Ar diena už leistino intervalo (min / max) – tokios pasirinkti negalima (ir dienų tinklelyje, ir „Šiandien“)
  const outOfRange = (iso: string) => (min !== undefined && min !== '' && iso < min) || (max !== undefined && max !== '' && iso > max);

  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false); // ar po kito piešimo fokusą perkelti ant aktyvios dienos (judant klaviatūra)
  const dialogId = useId();
  const hintId = useId();
  // Telefone (pirštas) klaviatūra uždengtų kalendorių, todėl ten klaviatūros nerodome – datą renkamės kalendoriuje
  const touch = useMediaQuery('(pointer: coarse)');

  // Puslapis pakeitė reikšmę (pvz., „Išvalyti filtrus“) – atnaujiname ir lauką. Bet jei reikšmė sutampa su tuo, ką
  // dabar rodo laukas (pvz., žmogus ištrynė skaitmenį ir puslapis gavo „“), rašomo teksto nelieskime.
  const implied = parseIso(draft) ? draft : '';
  if (value !== seen) {
    setSeen(value);
    if (value !== implied) setDraft(value);
  }

  // Jei kalendorius, išlygiuotas pagal lauko kairį kraštą, išlįstų už ekrano dešinėje (pvz., laukas „Iki“ eilutės gale),
  // lygiuojame pagal dešinį. useLayoutEffect – matuojame ir pataisome DAR PRIEŠ piešiant ekrane, kad kalendorius nešokinėtų.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const popup = popupRef.current;
    if (!open || !wrap || !popup) return;
    setAlignRight(wrap.getBoundingClientRect().left + popup.offsetWidth > document.documentElement.clientWidth - 8);
  }, [open]);

  // Po judėjimo klaviatūra fokusas perkeliamas ant naujos dienos (ji tik ką nupiešta, todėl – po piešimo)
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popupRef.current?.querySelector<HTMLElement>(`[data-iso="${focusIso}"]`)?.focus();
  }, [open, focusIso]);

  // Paspaudimas už lauko ribų uždaro kalendorių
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

  // Rašymas: paliekame tik skaitmenis ir patys įdedame brūkšnelius (rašai 20261119 → 2026-11-19). Puslapiui
  // pranešame tik kai tekstas yra TIKRA data; kitu atveju filtras išvalomas, kad ekranas nerodytų seno filtro.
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

  // Klaviatūra kalendoriuje: Esc uždaro; rodyklės ir Home/End/PageUp/PageDown judina dieną (tik kai fokusas ant dienos)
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
    // onBlur: fokusui išėjus iš viso lauko (ne tik iš <input>) kalendorius užsidaro, o neužbaigtas tekstas grįžta į tikrą datą
    <div
      className="date-field"
      ref={wrapRef}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && wrapRef.current?.contains(event.relatedTarget)) return;
        setOpen(false);
        setDraft(value);
      }}
    >
      {/* <label> apgaubia TIK užrašą ir lauką (ne kalendorių): taip skaitytuvui laukas vadinasi „Nuo“, o ne „Nuo ‹ › 1 2 3…“.
          Paspaudus BET KURIĄ lauko vietą atsidaro kalendorius. Paaiškinimas skaitytuvui – aria-describedby (tekstas žemiau). */}
      <label>
        {/* Užrašas atskirame <span>: label yra stulpelis (užrašas virš lauko), o žvaigždutė turi likti toje pačioje eilutėje */}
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
      {/* Ikona tik primena, kad čia data; spaudimas praeina pro ją į patį lauką (CSS pointer-events: none) */}
      <Icon name="calendar" className="date-field-icon" />

      {open && view !== null && (
        // onMouseDown preventDefault – paspaudus kalendoriuje fokusas lieka lauke (kitaip Safari uždarytų kalendorių dar
        // prieš paspaudimą). Klaviatūros apdorojimas ant paties langelio: klavišai iš vidinių mygtukų „iškyla“ čia.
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
            {/* aria-live – pakeitus mėnesį skaitytuvas pasako naują pavadinimą */}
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

          {/* Dienų pavadinimai – tik akims; kiekvienas dienos mygtukas turi pilną pavadinimą skaitytuvui */}
          <div className="date-weekdays" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>

          <div className="date-grid">
            {/* Tušti langeliai prieš pirmą mėnesio dieną, kad ji atsidurtų po tinkama savaitės diena */}
            {Array.from({ length: weekdayIndex({ ...view, day: 1 }) }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysInMonth(view.year, view.month) }, (_, i) => {
              const iso = toIso({ year: view.year, month: view.month, day: i + 1 });
              const selected = iso === value;
              const off = outOfRange(iso);
              return (
                // tabIndex: Tab patenka tik ant aktyvios dienos (kitas – rodyklėmis), kad nereikėtų spausti Tab 30 kartų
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
            {/* „Šiandien“ laikosi tų pačių ribų kaip dienos: jei šiandiena už min / max, mygtukas išjungtas
                (kitaip „Nuo“ būtų galima nustatyti vėlesnę už „Iki“) */}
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
