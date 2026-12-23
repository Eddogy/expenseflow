import { useTranslation } from 'react-i18next';
import { formatMoney, formatRoundMoney } from '../../lib/format.ts';
import { monthName, monthShort } from '../../lib/labels.ts';
import type { MonthTotal } from '../../api/types.ts';

// The amount of this month, a comparison with the last one and bars of 6 months. SVG without a library;
// a screen reader gets a hidden table.

const W = 360; // the canvas of the small bars
const H = 96;
const BAR = 30;
const PLOT = 70;

const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1; // "2026-11" → 10

export function MonthlyChart({ title, data, embedded = false }: { title: string; data: readonly MonthTotal[]; embedded?: boolean }) {
  const { t } = useTranslation();
  const totals = data.map((m) => m.done + m.waiting);
  const max = Math.max(1, ...totals);
  const last = data.length - 1;
  const now = data[last];
  const nowTotal = totals[last] ?? 0;
  const prevTotal = totals[last - 1] ?? 0;
  const slot = W / data.length;

  return (
    <figure className={embedded ? 'chart chart-trend chart-embedded' : 'chart chart-trend panel panel-body'}>
      <figcaption className="chart-title">{title}</figcaption>
      <div className="trend">
        <div className="trend-main">
          <span className="trend-label">{now ? t('{{month}} so far', { month: monthName(monthIndex(now.month)) }) : ''}</span>
          <span className="trend-big">{formatMoney(nowTotal)}</span>
          <span className="trend-note">
            {t('last month {{total}}', { total: formatMoney(prevTotal) })}
            {now && now.waiting > 0 && `, ${t('awaiting a decision {{total}}', { total: formatMoney(now.waiting) })}`}
          </span>
        </div>
        {/* A screen reader reads the numbers from the table below */}
        <svg className="trend-bars" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
          {data.map((m, i) => {
            const h = Math.max((totals[i] ?? 0) / max * PLOT, 3);
            const x = i * slot + (slot - BAR) / 2;
            return (
              <g key={m.month} className={i === last ? 'chart-col is-now' : 'chart-col'}>
                <rect className="trend-bar" x={x} y={PLOT - h + 4} width={BAR} height={h} rx={6} />
                <text className="trend-value" x={x + BAR / 2} y={PLOT - h - 2} textAnchor="middle">
                  {formatRoundMoney(totals[i] ?? 0)}
                </text>
                <text className="trend-month" x={x + BAR / 2} y={H - 4} textAnchor="middle">
                  {monthShort(monthIndex(m.month))}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {/* The wrapping div is hidden; otherwise the caption would stick out */}
      <div className="visually-hidden">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Month')}</th>
              <th scope="col">{t('Approved or paid')}</th>
              <th scope="col">{t('Awaiting decision')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.month}>
                <th scope="row">{m.month}</th>
                <td>{formatMoney(m.done)}</td>
                <td>{formatMoney(m.waiting)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
