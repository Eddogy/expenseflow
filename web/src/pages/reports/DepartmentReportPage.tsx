import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { departmentReportQuery } from '../../api/queries.ts';
import type { ExpenseStatus } from '../../api/types.ts';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { teamMonths, teamReport } from '../../features/reports/team.ts';
import { useReportPeriod } from '../../features/reports/useReportPeriod.ts';
import { YearMonths } from '../../features/reports/YearMonths.tsx';
import { formatMoney } from '../../lib/format.ts';
import { monthName } from '../../lib/labels.ts';

// The team report for a manager: who in the team spent how much, and where that money is now.
// The whole year at first; a click on a month shows only that month, one more click brings the year back.

// The columns follow the path of an expense: submitted, approved, paid; rejected is last
const statusColumns: readonly ExpenseStatus[] = ['Submitted', 'Approved', 'Paid', 'Rejected'];

export function DepartmentReportPage() {
  const { t } = useTranslation();
  const period = useReportPeriod();
  const { year, month } = period;
  const query = useQuery(departmentReportQuery(year));
  const summary = query.data;
  const team = summary && teamReport(summary, month);

  return (
    <>
      <YearMonths title={t('Team report')} period={period} totals={summary ? teamMonths(summary) : []} linkOf={(m) => (m === month ? `?year=${year}` : `?year=${year}&month=${m}`)} />
      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {team !== undefined && (
        <section aria-labelledby="team-people">
          <div className="year-part">
            <h2 id="team-people">
              {month === null ? t('The whole year') : monthName(month - 1)}: {formatMoney(team.all.total)}
            </h2>
            {month !== null && <Link to={`?year=${year}`}>{t('Show the whole year')}</Link>}
          </div>
          {team.rows.length === 0 ? (
            <Empty>{month === null ? t('There are no team expenses in {{year}}.', { year }) : t('The team spent nothing this month.')}</Empty>
          ) : (
            <div className="table-wrap" role="region" aria-label={t('By person')}>
              <table className="data table-fit">
                <thead>
                  <tr>
                    <th scope="col">{t('Employee')}</th>
                    {statusColumns.map((s) => (
                      <th key={s} scope="col" className="num hide-phone">
                        <StatusBadge status={s} />
                      </th>
                    ))}
                    <th scope="col" className="num hide-phone">{t('Waiting for payment')}</th>
                    <th scope="col" className="num">{t('Paid out')}</th>
                    <th scope="col" className="num">{t('Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {team.rows.map((row) => (
                    <tr key={row.employeeId}>
                      <th scope="row">{row.employeeName}</th>
                      {statusColumns.map((s) => (
                        <td key={s} className={row.counts[s] === 0 ? 'num hide-phone muted' : 'num hide-phone'}>
                          {row.counts[s]}
                        </td>
                      ))}
                      <td className="num hide-phone">{formatMoney(row.approvedAmount)}</td>
                      <td className="num">{formatMoney(row.paidAmount)}</td>
                      <td className="num strong">{formatMoney(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{t('Total')}</th>
                    {statusColumns.map((s) => (
                      <td key={s} className="num hide-phone">
                        {team.all.counts[s]}
                      </td>
                    ))}
                    <td className="num hide-phone">{formatMoney(team.all.approvedAmount)}</td>
                    <td className="num">{formatMoney(team.all.paidAmount)}</td>
                    <td className="num">{formatMoney(team.all.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="field-hint">{t('Rejected expenses are counted but not added to the amounts.')}</p>
        </section>
      )}
    </>
  );
}
