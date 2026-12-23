import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { departmentReportQuery } from '../../api/queries.ts';
import type { ExpenseStatus } from '../../api/types.ts';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { pivotByEmployee, type Pivot } from '../../features/reports/pivot.ts';
import { currentYearLt, formatMoney } from '../../lib/format.ts';
import { monthIndexes, monthName, monthShort } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';

// The team report for a manager: only their own team's expenses by status and month.
// The server adds up the amounts (GROUP BY), pivot.ts makes the table "employees × months"; the year is in the address.

// The columns follow the path of an expense: submitted → approved → paid; rejected is last
const statusColumns: readonly ExpenseStatus[] = ['Submitted', 'Approved', 'Paid', 'Rejected'];

export function DepartmentReportPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const thisYear = currentYearLt();
  // This year and the two before it; any other value in the address becomes this year
  const years = [thisYear, thisYear - 1, thisYear - 2];
  // Digits only: Number('2.026e3') would be 2026
  const requested = parseId(params.get('year') ?? '') ?? 0;
  const year = years.includes(requested) ? requested : thisYear;

  const query = useQuery(departmentReportQuery(year));
  const pivot = query.data ? pivotByEmployee(query.data) : null;

  return (
    <>
      <PageHeader
        title={t('Team report')}
        subtitle={pivot === null || pivot.rows.length === 0 ? t('Team expenses by status and month') : t('{{grandTotal}} in total (without rejected ones)', { grandTotal: formatMoney(pivot.grandTotal) })}
        actions={
          <form className="period" aria-label={t('Period')} onSubmit={(e) => e.preventDefault()}>
            <select className="input" aria-label={t('Year')} value={year} onChange={(e) => setParams({ year: e.target.value })}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </form>
        }
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {pivot !== null && (pivot.rows.length === 0 ? <Empty>{t('There are no team expenses in {{year}}.', { year })}</Empty> : <Tables summary={pivot} />)}
    </>
  );
}

function Tables({ summary }: { summary: Pivot }) {
  const { t } = useTranslation();
  return (
    <>
      <h2 className="section-title">{t('Expenses by status')}</h2>
      <div className="table-wrap" role="region" aria-label={t('Expenses by status')}>
        <table className="data">
          <thead>
            <tr>
              <th scope="col">{t('Employee')}</th>
              {statusColumns.map((s) => (
                <th key={s} scope="col" className="num">
                  <StatusBadge status={s} />
                </th>
              ))}
              <th scope="col" className="num">
                {t('Approved amount')}
              </th>
              <th scope="col" className="num">
                {t('Paid amount')}
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.employeeId}>
                <th scope="row">{row.employeeName}</th>
                {statusColumns.map((s) => (
                  <td key={s} className="num">
                    {row.counts[s]}
                  </td>
                ))}
                <td className="num">{formatMoney(row.approvedAmount)}</td>
                <td className="num">{formatMoney(row.paidAmount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('Total')}</th>
              {statusColumns.map((s) => (
                <td key={s} className="num strong">
                  {summary.counts[s]}
                </td>
              ))}
              <td className="num strong">{formatMoney(summary.approvedAmount)}</td>
              <td className="num strong">{formatMoney(summary.paidAmount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="field-hint">{t('Approved amount: expenses the manager approved that are not paid yet.')}</p>

      <h2 className="section-title">{t('Amounts by month (without rejected expenses)')}</h2>
      <div className="table-wrap" role="region" aria-label={t('Amounts by month')}>
        <table className="data pivot">
          <thead>
            <tr>
              <th scope="col">{t('Employee')}</th>
              {monthIndexes.map((i) => (
                <th key={i} scope="col" className="num">
                  <abbr title={monthName(i)}>{monthShort(i)}</abbr>
                </th>
              ))}
              <th scope="col" className="num">
                {t('Total')}
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.employeeId}>
                <th scope="row">{row.employeeName}</th>
                {row.months.map((amount, i) => (
                  <td key={i} className="num">
                    {amount > 0 ? formatMoney(amount) : '–'}
                  </td>
                ))}
                <td className="num strong">{formatMoney(row.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('Total')}</th>
              {summary.monthTotals.map((amount, i) => (
                <td key={i} className="num strong">
                  {amount > 0 ? formatMoney(amount) : '–'}
                </td>
              ))}
              <td className="num strong">{formatMoney(summary.grandTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
