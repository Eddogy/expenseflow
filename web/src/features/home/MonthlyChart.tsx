import { formatMoney } from '../../lib/format.ts';
import { monthNames } from '../../lib/labels.ts';
import type { MonthTotal } from '../../api/types.ts';

// ============================================================================
// MonthlyChart.tsx – „Išlaidos per 6 mėnesius“ (vadovui – jo skyriaus, buhalteriui – visos įmonės) kaip
// SKAIČIUS IR TENDENCIJA: didžiausia – šio mėnesio suma, po ja – palyginimas su praeitu mėnesiu ir kiek dar laukia
// sprendimo, o šalia – maži 6 mėnesių stulpeliai tendencijai (dabartinis – mėtinis). Kaip banko programėlėse:
// pirmiausia atsakoma „kiek šį mėnesį?“, o ne verčiama skaityti didelę diagramą.
// Piešiama SVG be bibliotekos; spalvos – site.css klasėse. Skaitytuvui – paslėpta lentelė su visais skaičiais.
// ============================================================================

const W = 360; // mažų stulpelių drobė
const H = 96;
const BAR = 30;
const PLOT = 70;

// Trumpi mėnesių vardai po stulpeliais: rugpjūtis ir rugsėjis abu prasidėtų „Rug.“, todėl – savi trumpiniai
const shortNames = ['Sau', 'Vas', 'Kov', 'Bal', 'Geg', 'Bir', 'Lie', 'Rgp', 'Rgs', 'Spa', 'Lap', 'Gru'];
const short = (month: string) => shortNames[Number(month.slice(5, 7)) - 1] ?? '';

export function MonthlyChart({ title, data, embedded = false }: { title: string; data: readonly MonthTotal[]; embedded?: boolean }) {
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
          <span className="trend-label">{now ? `${monthNames[Number(now.month.slice(5, 7)) - 1] ?? ''} iki šiol` : ''}</span>
          <span className="trend-big">{formatMoney(nowTotal)}</span>
          <span className="trend-note">
            praeitą mėnesį {formatMoney(prevTotal)}
            {now && now.waiting > 0 && <>, laukia sprendimo {formatMoney(now.waiting)}</>}
          </span>
        </div>
        {/* aria-hidden – skaičius perskaito iš lentelės žemiau; užvedus pelę ant stulpelio parodoma jo suma */}
        <svg className="trend-bars" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
          {data.map((m, i) => {
            const h = Math.max((totals[i] ?? 0) / max * PLOT, 3);
            const x = i * slot + (slot - BAR) / 2;
            return (
              <g key={m.month} className={i === last ? 'chart-col is-now' : 'chart-col'}>
                <rect className="trend-bar" x={x} y={PLOT - h + 4} width={BAR} height={h} rx={6} />
                <text className="trend-value" x={x + BAR / 2} y={PLOT - h - 2} textAnchor="middle">
                  {Math.round(totals[i] ?? 0).toLocaleString('lt-LT')} €
                </text>
                <text className="trend-month" x={x + BAR / 2} y={H - 4} textAnchor="middle">
                  {short(m.month)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {/* Paslėptas apgaubiantis div (ne pati lentelė): lentelės antraštė (caption) „išlįsdavo“ ir matėsi po diagrama */}
      <div className="visually-hidden">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Mėnuo</th>
              <th scope="col">Patvirtinta ar apmokėta</th>
              <th scope="col">Laukia sprendimo</th>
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
