import { Link } from 'react-router';
import type { ExpenseStatus } from '../../api/types.ts';
import { AnimatedNumber } from '../../components/AnimatedNumber.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { formatMoney, plural } from '../../lib/format.ts';

// „Mano išlaidos“ kaip pinigų kelias: Pateikta → Patvirtinta → Apmokėta, dalies ilgis – pagal sumą.
// Atmestos – atskirai. Pločiai – SVG atributai, ne inline stilius.

interface StatusTotal {
  status: ExpenseStatus;
  count: number;
  sum: number;
}

const path: readonly { status: ExpenseStatus; note: string }[] = [
  { status: 'Pateikta', note: 'laukia vadovo' },
  { status: 'Patvirtinta', note: 'laukia buhalterijos' },
  { status: 'Apmoketa', note: 'pervesta jums' },
];

const forms = ['išlaida', 'išlaidos', 'išlaidų'] as const;
const GAP = 0.6; // tarpas tarp dalių juostoje (SVG vienetais iš 100)

export function MoneyFlow({ totals, animate }: { totals: readonly StatusTotal[]; animate: boolean }) {
  const of = (status: ExpenseStatus) => totals.find((t) => t.status === status) ?? { status, count: 0, sum: 0 };
  const parts = path.map((p) => ({ ...p, ...of(p.status) }));
  const rejected = of('Atmesta');
  const total = parts.reduce((s, p) => s + p.sum, 0);

  // Netuščia dalis ne siauresnė nei 2 %, kad maža suma matytųsi
  const visible = parts.filter((p) => p.sum > 0);
  const room = 100 - GAP * Math.max(visible.length - 1, 0);
  const segments = parts.reduce<{ status: ExpenseStatus; x: number; width: number }[]>((list, p) => {
    const prev = list.findLast((s) => s.width > 0);
    const x = prev ? prev.x + prev.width + GAP : 0;
    const width = p.sum > 0 ? Math.max((p.sum / (total || 1)) * room, 2) : 0;
    return [...list, { status: p.status, x, width }];
  }, []);

  return (
    <section className={animate ? 'home-part money-flow is-first' : 'home-part money-flow'} aria-labelledby="money-flow-title">
      <div className="money-flow-top">
        <h2 id="money-flow-title">Mano išlaidos</h2>
        <p>
          iš viso <b>{formatMoney(total)}</b>
        </p>
      </div>

      <div className="money-flow-body">
        <div>
          {/* Juosta dekoratyvi – tą patį pasako sumos po ja */}
          <svg className="money-track" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {segments.map((s) => s.width > 0 && <rect key={s.status} className={`seg seg-${s.status.toLowerCase()}`} x={s.x} y={0} width={s.width} height={10} rx={1.2} />)}
          </svg>
          <div className="money-legs">
            {parts.map((p, i) => (
              <Link key={p.status} to={`/expenses?status=${p.status}`} className={`money-leg leg-${p.status.toLowerCase()}`}>
                <StatusBadge status={p.status} />
                <span className="money-big">
                  <AnimatedNumber value={p.sum} format={formatMoney} animate={animate} delay={150 + i * 150} />
                </span>
                <small>
                  {plural(p.count, forms)}, {p.note}
                </small>
              </Link>
            ))}
          </div>
        </div>

        <Link to="/expenses?status=Atmesta" className="money-leg money-side">
          <StatusBadge status="Atmesta" />
          <span className="money-big">{formatMoney(rejected.sum)}</span>
          <small>{plural(rejected.count, forms)}, grąžintos taisyti</small>
        </Link>
      </div>
    </section>
  );
}
