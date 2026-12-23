import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { MonthTotal } from '../../api/types.ts';
import { formatMoney } from '../../lib/format.ts';
import { monthName } from '../../lib/labels.ts';

const SHOWN = 3; // older months are in the report

/** The last months in words and amounts: what is approved, and what still waits, so the month is not finished yet. */
export function SpentMonths({ title, months, report }: { title: string; months: readonly MonthTotal[]; report: string }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="home-months">
      <h2 id="home-months">{title}</h2>
      <div className="paper">
        <ul className="ledger ledger-months">
          {months
            .slice(-SHOWN)
            .reverse()
            .map((m) => {
              const [year, month] = m.month.split('-').map(Number); // "2026-11"
              return (
                <li key={m.month}>
                  <Link to={`${report}?year=${year}&month=${month}`}>
                    <span>{monthName((month ?? 1) - 1)}</span>
                    <span className="ledger-note">{m.waiting > 0 && t('{{total}} still waiting', { total: formatMoney(m.waiting) })}</span>
                    <b>{formatMoney(m.done)}</b>
                  </Link>
                </li>
              );
            })}
        </ul>
      </div>
      <p className="home-more">
        <Link to={report}>{t('All months')}</Link>
      </p>
    </section>
  );
}
