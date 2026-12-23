import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/errors.ts';
import { downloadFile } from '../../api/files.ts';
import { monthlyReportQuery } from '../../api/queries.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { showToast } from '../../lib/toast.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { currentMonthLt, currentYearLt, formatDate, formatMoney, formatPercent } from '../../lib/format.ts';
import { categoryLabel, documentTypeLabel, monthIndexes, monthName } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';

// Approved and paid expenses of a month by department and employee, and the reclaimable VAT.
// The server creates the PDF, CSV and XML files; the period lives in the address.

// PDF is for reading and archiving; CSV and XML are for importing into accounting software
const reportFiles = ['PDF', 'CSV', 'XML'] as const;
type ReportFile = (typeof reportFiles)[number];
const fileUrl = (format: ReportFile, year: number, month: number) =>
  format === 'PDF' ? `/api/v1/reports/monthly/pdf?year=${year}&month=${month}` : `/api/v1/exports/monthly/${format.toLowerCase()}?year=${year}&month=${month}`;

export function MonthlyReportPage() {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where to return (lib/backTarget.ts)
  const [params, setParams] = useSearchParams();

  // A wrong value in the address (?month=13) becomes the default
  const thisYear = currentYearLt();
  const years = [thisYear, thisYear - 1, thisYear - 2];
  // Digits without a leading zero: Number('1e1') would be 10
  const requestedYear = parseId(params.get('year') ?? '') ?? 0;
  const requestedMonth = parseId(params.get('month') ?? '') ?? 0;
  const year = years.includes(requestedYear) ? requestedYear : thisYear;
  const month = requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : currentMonthLt();

  const query = useQuery(monthlyReportQuery(year, month));
  const report = query.data;

  // The file is downloaded with the cookie; while the server prepares the PDF, the button says "Preparing…"
  const download = useMutation({
    mutationFn: (format: ReportFile) => downloadFile(fileUrl(format, year, month)),
    onSuccess: (_data, format) => showToast(t('{{format}} file downloaded.', { format })),
    onError: (error) => showToast(t('Could not download the file: {{error}}', { error: errorMessage(error) }), 'danger'),
  });

  function changePeriod(next: { year?: number; month?: number }) {
    setParams({ year: String(next.year ?? year), month: String(next.month ?? month) });
  }

  return (
    <>
      <PageHeader
        title={t('Monthly report')}
        actions={
          <>
            <form className="period" aria-label={t('Period')} onSubmit={(e) => e.preventDefault()}>
              <select className="input" aria-label={t('Month')} value={month} onChange={(e) => changePeriod({ month: Number(e.target.value) })}>
                {monthIndexes.map((i) => (
                  <option key={i} value={i + 1}>
                    {monthName(i)}
                  </option>
                ))}
              </select>
              <select className="input" aria-label={t('Year')} value={year} onChange={(e) => changePeriod({ year: Number(e.target.value) })}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </form>
            {reportFiles.map((format) => {
              const busy = download.isPending && download.variables === format; // this very file is being prepared
              return (
                <button key={format} type="button" className={busy ? 'button button-second is-busy' : 'button button-second'} aria-busy={busy} disabled={download.isPending || report === undefined} onClick={() => download.mutate(format)}>
                  {busy ? t('Preparing…') : format}
                </button>
              );
            })}
          </>
        }
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {report === undefined ? null : report.rows.length === 0 ? (
        <Empty>{t('There are no approved or paid expenses this month.')}</Empty>
      ) : (
        <>
          <h2 className="section-title">{t('Summary by department and employee')}</h2>
          <div className="table-wrap" role="region" aria-label={t('Summary by department and employee')}>
            <table className="data table-fit">
              <thead>
                <tr>
                  <th scope="col">{t('Department / employee')}</th>
                  <th scope="col" className="num hide-phone">
                    {t('Expenses, count')}
                  </th>
                  <th scope="col" className="num">
                    {t('Amount')}
                  </th>
                  <th scope="col" className="num hide-phone">
                    {t('VAT')}
                  </th>
                  <th scope="col" className="num">
                    {t('Reclaimable VAT')}
                  </th>
                </tr>
              </thead>
              {/* Each department has its own <tbody>: the total of the department, then its employees */}
              {report.departments.map((d) => (
                <tbody key={d.department}>
                  <tr className="subtotal">
                    <th scope="row">{d.department}</th>
                    <td className="num hide-phone">{d.expenseCount}</td>
                    <td className="num">{formatMoney(d.amount)}</td>
                    <td className="num hide-phone">{formatMoney(d.vatAmount)}</td>
                    <td className="num">{formatMoney(d.deductibleVat)}</td>
                  </tr>
                  {d.employees.map((e) => (
                    <tr key={e.employeeId}>
                      <th scope="row" className="indent">
                        {e.employeeName}
                      </th>
                      <td className="num hide-phone">{e.expenseCount}</td>
                      <td className="num">{formatMoney(e.amount)}</td>
                      <td className="num hide-phone">{formatMoney(e.vatAmount)}</td>
                      <td className="num">{formatMoney(e.deductibleVat)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot>
                <tr>
                  <th scope="row">{t('Total')}</th>
                  <td className="num strong hide-phone">{report.rows.length}</td>
                  <td className="num strong">{formatMoney(report.totalAmount)}</td>
                  <td className="num strong hide-phone">{formatMoney(report.totalVat)}</td>
                  <td className="num strong">{formatMoney(report.totalDeductibleVat)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <h2 className="section-title">{t('Expenses')}</h2>
          <div className="table-wrap" role="region" aria-label={t("Table of the month's expenses")}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col">{t('No.')}</th>
                  <th scope="col">{t('Date')}</th>
                  <th scope="col">{t('Employee')}</th>
                  <th scope="col">{t('Vendor')}</th>
                  <th scope="col">{t('Project')}</th>
                  <th scope="col">{t('Category')}</th>
                  <th scope="col" className="num">
                    {t('Amount')}
                  </th>
                  <th scope="col" className="num">
                    {t('VAT')}
                  </th>
                  <th scope="col" className="num">
                    {t('Reclaimable VAT')}
                  </th>
                  <th scope="col">{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <ClickableRow key={r.expenseId} to={`/expenses/${r.expenseId}`} state={cameFrom(location)}>
                    <td>
                      <Link to={`/expenses/${r.expenseId}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{expenseId}}', { expenseId: r.expenseId })}>
                        #{r.expenseId}
                      </Link>
                    </td>
                    <td className="nowrap">{formatDate(r.expenseDate)}</td>
                    <td className="card-main">
                      {r.employeeName}
                      <span className="muted block">{r.department}</span>
                      <span className="card-sub"><span className="nowrap">{formatDate(r.expenseDate)}</span> · {r.vendorName}</span>
                    </td>
                    <td>
                      {r.vendorName}
                      <span className="muted block">{r.vendorVatCode}</span>
                    </td>
                    <td className="nowrap">{r.projectCode}</td>
                    <td>
                      {categoryLabel(r.category)}
                      <span className="muted block">{documentTypeLabel(r.documentType)}</span>
                    </td>
                    <td className="num card-value">{formatMoney(r.amount)}</td>
                    <td className="num">
                      {formatMoney(r.vatAmount)}
                      <span className="muted block">{formatPercent(r.vatRate)}</span>
                    </td>
                    <td className="num">{formatMoney(r.deductibleVat)}</td>
                    <td className="card-side">
                      <StatusBadge status={r.status} />
                      {/* The number of the bank transfer is often copied, so a click on it does not open the expense */}
                      {r.paymentReference !== null && <span className="muted block nowrap" data-copy>{r.paymentReference}</span>}
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-hint">{t('VAT is reclaimable only from VAT invoices, and 50% of it for client entertainment.')}</p>
        </>
      )}
    </>
  );
}
