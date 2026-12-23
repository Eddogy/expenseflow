import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatMoney, formatRoundMoney } from '../lib/format.ts';
import { monthName, monthShort } from '../lib/labels.ts';

// Spending of the months as bars on a line. The height is an attribute of the SVG, because the website has no inline styles.

export interface MonthBar {
  key: string;
  month: number; // 0 is January
  total: number;
  now?: boolean; // the current or the chosen month
  to?: string; // where a click leads
}

const TALLEST = 132; // px of the tallest bar

export function MonthBars({ label, months }: { label: string; months: readonly MonthBar[] }) {
  const max = Math.max(1, ...months.map((m) => m.total));

  // Twelve bars are wider than a phone: the chosen month is brought to the middle, without one the last months are shown
  const list = useRef<HTMLOListElement>(null);
  const chosen = months.findIndex((m) => m.now);
  useEffect(() => {
    if (list.current === null) return;
    const bar = list.current.children[chosen];
    list.current.scrollLeft = bar instanceof HTMLElement ? bar.offsetLeft - (list.current.clientWidth - bar.offsetWidth) / 2 : list.current.scrollWidth;
  }, [chosen]);

  return (
    <ol ref={list} className="months" aria-label={label}>
      {months.map((m) => {
        const height = Math.max(3, Math.round((m.total / max) * TALLEST)); // a small amount is still seen
        const className = `month${m.now ? ' is-now' : ''}${m.total === 0 ? ' is-empty' : ''}`;
        const content: ReactNode = (
          <>
            <b aria-hidden="true">{m.total === 0 ? '–' : formatRoundMoney(m.total)}</b>
            {m.total > 0 && <svg className="month-bar" height={height} aria-hidden="true" focusable="false" />}
            <span className="month-name" aria-hidden="true">
              <span>{months.length > 6 ? monthShort(m.month) : monthName(m.month)}</span>
              <span>{monthShort(m.month)}</span>
            </span>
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
