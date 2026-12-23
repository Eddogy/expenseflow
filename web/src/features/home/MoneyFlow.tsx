import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { ExpenseStatus } from '../../api/types.ts';
import { AnimatedNumber } from '../../components/AnimatedNumber.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import type { TextKey } from '../../i18n/index.ts';
import { formatMoney } from '../../lib/format.ts';

// "My expenses" as the path of the money: Submitted → Approved → Paid, the length of each part follows its amount.
// Rejected ones are separate. The widths are SVG attributes, not inline styles.

interface StatusTotal {
  status: ExpenseStatus;
  count: number;
  sum: number;
}

const path: readonly { status: ExpenseStatus; note: TextKey }[] = [
  { status: 'Submitted', note: 'with the manager' },
  { status: 'Approved', note: 'with accounting' },
  { status: 'Paid', note: 'sent to you' },
];

const GAP = 0.6; // the gap between the parts of the bar (in SVG units out of 100)

export function MoneyFlow({ totals, animate }: { totals: readonly StatusTotal[]; animate: boolean }) {
  const { t } = useTranslation();
  const of = (status: ExpenseStatus) => totals.find((x) => x.status === status) ?? { status, count: 0, sum: 0 };
  const parts = path.map((p) => ({ ...p, ...of(p.status) }));
  const rejected = of('Rejected');
  const total = parts.reduce((s, p) => s + p.sum, 0);

  // A part with money is at least 2% wide, so that a small amount can be seen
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
        <h2 id="money-flow-title">{t('My expenses')}</h2>
        <p>
          {t('in total')} <b>{formatMoney(total)}</b>
        </p>
      </div>

      <div className="money-flow-body">
        <div>
          {/* The bar is decoration: the amounts below it say the same */}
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
                  {t('{{count}} expenses', { count: p.count })}, {t(p.note)}
                </small>
              </Link>
            ))}
          </div>
        </div>

        <Link to="/expenses?status=Rejected" className="money-leg money-side">
          <StatusBadge status="Rejected" />
          <span className="money-big">{formatMoney(rejected.sum)}</span>
          <small>{t('{{count}} expenses', { count: rejected.count })}, {t('to be corrected')}</small>
        </Link>
      </div>
    </section>
  );
}
