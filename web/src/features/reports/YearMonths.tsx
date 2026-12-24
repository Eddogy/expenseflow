import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { formatMoney, formatRoundMoney } from '../../lib/format.ts';
import { monthName, monthShort } from '../../lib/labels.ts';
import type { ReportPeriod } from './useReportPeriod.ts';

interface YearMonthsProps {
  title: string; // the name of the report
  period: ReportPeriod;
  /** The amounts of January–December; empty while they are loading. */
  totals: readonly number[];
  linkOf: (month: number) => string;
}

/** The top of a report: a large year and its 12 months. A click on a month opens it. */
export function YearMonths({ title, period, totals, linkOf }: YearMonthsProps) {
  const { t } = useTranslation();
  const { year, month, hasOlder, hasNewer } = period;
  return (
    <header className="year-top band night">
      <title>{`${title} – ExpenseFlow`}</title>
      <div className="year-head">
        <h1>
          <span className="year-title">{title}</span> {year}
        </h1>
        <nav className="year-switch" aria-label={t('Year')}>
          {hasOlder && (
            <Link to={`?year=${year - 1}`} >
              <Icon name="chevronLeft" />
              {year - 1}
            </Link>
          )}
          {hasNewer && (
            <Link to={`?year=${year + 1}`} >
              {year + 1}
              <Icon name="chevronRight" />
            </Link>
          )}
        </nav>
      </div>
      <ol className="year-months" aria-label={t('Months of {{year}}', { year })}>
        {Array.from({ length: 12 }, (_, i) => {
          const total = totals[i] ?? 0;
          return (
            <li key={i}>
              <Link to={linkOf(i + 1)} className={total === 0 ? 'is-empty' : undefined} aria-current={month === i + 1 ? 'true' : undefined} preventScrollReset>
                <span aria-hidden="true">{monthShort(i)}</span>
                <b aria-hidden="true">{total === 0 ? '–' : formatRoundMoney(total)}</b>
                <span className="visually-hidden">
                  {monthName(i)}: {formatMoney(total)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </header>
  );
}
