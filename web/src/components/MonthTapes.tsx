import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatMoney, formatRoundMoney } from '../lib/format.ts';
import { monthName, monthShort } from '../lib/labels.ts';

// Months as strips of paper hanging from a rail: the more was spent, the longer the strip.
// The length is an attribute of the SVG inside, because the website has no inline styles.

export interface MonthTape {
  key: string;
  month: number; // 0 is January
  total: number;
  now?: boolean; // the current or the chosen month
  to?: string; // where a click leads
}

const LONGEST = 150; // px of the longest strip

export function MonthTapes({ label, months }: { label: string; months: readonly MonthTape[] }) {
  const max = Math.max(1, ...months.map((m) => m.total));

  // Twelve strips are wider than a phone: the chosen month is brought to the middle, without one the last months are shown
  const list = useRef<HTMLOListElement>(null);
  const chosen = months.findIndex((m) => m.now);
  useEffect(() => {
    if (list.current === null) return;
    const strip = list.current.children[chosen];
    list.current.scrollLeft = strip instanceof HTMLElement ? strip.offsetLeft - (list.current.clientWidth - strip.offsetWidth) / 2 : list.current.scrollWidth;
  }, [chosen]);

  return (
    <ol ref={list} className="tapes" aria-label={label}>
      {months.map((m) => {
        const length = Math.round((m.total / max) * LONGEST);
        const className = `tape torn${m.now ? ' is-now' : ''}${m.total === 0 ? ' is-empty' : ''}`;
        const content: ReactNode = (
          <>
            <span className="tape-month" aria-hidden="true">
              {months.length > 6 ? monthShort(m.month) : monthName(m.month)}
            </span>
            <span className="tape-month-short" aria-hidden="true">
              {monthShort(m.month)}
            </span>
            {length > 6 ? <svg className="tape-lines" height={length} aria-hidden="true" focusable="false" /> : <span className="tape-gap" />}
            <b aria-hidden="true">{m.total === 0 ? '–' : formatRoundMoney(m.total)}</b>
            <span className="visually-hidden">
              {monthName(m.month)}: {formatMoney(m.total)}
            </span>
          </>
        );
        return (
          <li key={m.key}>
            {m.to === undefined ? (
              <div className={className}>{content}</div>
            ) : (
              <Link to={m.to} className={className} aria-current={m.now ? 'true' : undefined} preventScrollReset>
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
