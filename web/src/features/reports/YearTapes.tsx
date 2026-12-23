import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { MonthTapes, type MonthTape } from '../../components/MonthTapes.tsx';
import type { ReportPeriod } from './useReportPeriod.ts';

interface YearTapesProps {
  title: string; // the name of the report
  period: ReportPeriod;
  /** The amounts of January–December; empty while they are loading. */
  totals: readonly number[];
  linkOf: (month: number) => string;
}

/** The top of a report: a large year and its 12 months hanging from the bar. A click on a month opens it. */
export function YearTapes({ title, period, totals, linkOf }: YearTapesProps) {
  const { t } = useTranslation();
  const { year, month, hasOlder, hasNewer } = period;
  const months: MonthTape[] = Array.from({ length: 12 }, (_, i) => ({
    key: String(i),
    month: i,
    total: totals[i] ?? 0,
    now: month === i + 1,
    to: linkOf(i + 1),
  }));
  return (
    <header className="year-top">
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
      <MonthTapes label={t('Months of {{year}}', { year })} months={months} />
    </header>
  );
}
