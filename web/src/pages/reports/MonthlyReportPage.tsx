import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/errors.ts';
import { downloadFile } from '../../api/files.ts';
import { monthlyReportQuery, reportYearQuery } from '../../api/queries.ts';
import type { MonthlyReport } from '../../api/types.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { LostVat } from '../../features/reports/LostVat.tsx';
import { MonthSlip } from '../../features/reports/MonthSlip.tsx';
import { useReportPeriod } from '../../features/reports/useReportPeriod.ts';
import { YearMonths } from '../../features/reports/YearMonths.tsx';
import { showToast } from '../../lib/toast.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { currentMonthLt, currentYearLt, formatDate, formatMoney, formatPercent } from '../../lib/format.ts';
import { categoryLabel, documentTypeLabel, monthName } from '../../lib/labels.ts';

// Approved and paid expenses of one month and the VAT that can be reclaimed.
// At the top the whole year hangs as paper strips; the chosen month becomes one receipt with its files under it.

// PDF is for reading and archiving; CSV and XML are for importing into accounting software
const reportFiles = ['PDF', 'CSV', 'XML'] as const;
type ReportFile = (typeof reportFiles)[number];
const fileUrl = (format: ReportFile, year: number, month: number) =>
  format === 'PDF' ? `/api/v1/reports/monthly/pdf?year=${year}&month=${month}` : `/api/v1/exports/monthly/${format.toLowerCase()}?year=${year}&month=${month}`;

export function MonthlyReportPage() {
  const { t } = useTranslation();
  const period = useReportPeriod();
  const totals = useQuery(reportYearQuery(period.year)).data ?? [];

  // Nothing chosen: this month, and in an older year its last month with expenses
  const isThisYear = period.year === currentYearLt();
  const lastUsed = totals.reduce((last, m, i) => (m.done > 0 ? i + 1 : last), 0);
  const month = period.month ?? (isThisYear ? currentMonthLt() : lastUsed || 12);

  const query = useQuery(monthlyReportQuery(period.year, month));
  const report = query.data;

  return (
    <>
      <YearMonths title={t('Monthly report')} period={{ ...period, month }} totals={totals.map((m) => m.done)} linkOf={(m) => `?year=${period.year}&month=${m}`} />
      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {report !== undefined &&
        (report.rows.length === 0 ? (
          <Empty>{t('No approved or paid expenses in {{month}} {{year}}.', { month: monthName(month - 1), year: period.year })}</Empty>
        ) : (
          <div className="month-cols">
            <aside className="month-side">
              <MonthSlip report={report} notOver={isThisYear && month === currentMonthLt()} />
              <Files year={period.year} month={month} />
            </aside>
            <div className="month-tables">
              <div className="month-tables-short">
                <ByPerson report={report} />
                <LostVat report={report} />
              </div>
              <Rows report={report} />
            </div>
          </div>
        ))}
    </>
  );
}

/** The files of the month. They are downloaded with the cookie; while the server prepares one, its button says so. */
function Files({ year, month }: { year: number; month: number }) {
  const { t } = useTranslation();
  const download = useMutation({
    mutationFn: (format: ReportFile) => downloadFile(fileUrl(format, year, month)),
    onSuccess: (_data, format) => showToast(t('{{format}} file downloaded.', { format })),
    onError: (error) => showToast(t('Could not download the file: {{error}}', { error: errorMessage(error) }), 'danger'),
  });
  return (
    <div className="month-files" role="group" aria-label={t('Download the month')}>
      {reportFiles.map((format) => {
        const busy = download.isPending && download.variables === format; // this very file is being prepared
        return (
          <button key={format} type="button" className={busy ? 'button button-second is-busy' : 'button button-second'} aria-busy={busy} disabled={download.isPending} onClick={() => download.mutate(format)}>
            {format}
          </button>
        );
      })}
    </div>
  );
}

function ByPerson({ report }: { report: MonthlyReport }) {
  const { t } = useTranslation();
  const shared = report.departments.filter((d) => d.employees.length > 1);
  return (
    <section>
      <h2 id="month-people">{t('By person')}</h2>
      <div className="table-wrap" role="region" aria-labelledby="month-people">
        <table className="data table-fit">
          <thead>
            <tr>
              <th scope="col">{t('Employee')}</th>
              <th scope="col" className="col-from-m">{t('Department')}</th>
              <th scope="col" className="num col-from-m">{t('Expenses')}</th>
              <th scope="col" className="num">{t('Amount')}</th>
              <th scope="col" className="num col-from-m">{t('VAT')}</th>
              <th scope="col" className="num">{t('Reclaimable VAT')}</th>
            </tr>
          </thead>
          <tbody>
            {report.departments.flatMap((d) =>
              d.employees.map((e) => (
                <tr key={e.employeeId}>
                  <th scope="row">{e.employeeName}</th>
                  <td className="col-from-m">{d.department}</td>
                  <td className="num col-from-m">{e.expenseCount}</td>
                  <td className="num">{formatMoney(e.amount)}</td>
                  <td className="num col-from-m">{formatMoney(e.vatAmount)}</td>
                  <td className="num">{formatMoney(e.deductibleVat)}</td>
                </tr>
              )),
            )}
          </tbody>
          {/* One person in a department: the total would repeat the row above */}
          {shared.length > 0 && (
            <tfoot>
              {shared.map((d) => (
                <tr key={d.department}>
                  <th scope="row">{t('{{department}}, total', { department: d.department })}</th>
                  <td className="col-from-m">&nbsp;</td>
                  <td className="num col-from-m">{d.expenseCount}</td>
                  <td className="num">{formatMoney(d.amount)}</td>
                  <td className="num col-from-m">{formatMoney(d.vatAmount)}</td>
                  <td className="num">{formatMoney(d.deductibleVat)}</td>
                </tr>
              ))}
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

function Rows({ report }: { report: MonthlyReport }) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where to return (lib/backTarget.ts)
  return (
    <section className="month-rows" aria-labelledby="month-rows">
      <h2 id="month-rows">{t('Expenses')}</h2>
      <div className="table-wrap" role="region" aria-label={t("Table of the month's expenses")}>
        <table className="data table-cards">
          <thead>
            <tr>
              <th scope="col">{t('No.')}</th>
              <th scope="col">{t('Date')}</th>
              <th scope="col">{t('Employee')}</th>
              <th scope="col">{t('Vendor')}</th>
              <th scope="col">{t('Category')}</th>
              <th scope="col" className="num">{t('Amount')}</th>
              <th scope="col" className="num">{t('VAT')}</th>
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
                  <span className="muted block">{r.projectCode}</span>
                  <span className="card-sub">
                    <span className="nowrap">{formatDate(r.expenseDate)}</span>, {r.vendorName}
                  </span>
                </td>
                <td>
                  {r.vendorName}
                  <span className="muted block">{r.vendorVatCode}</span>
                </td>
                <td>
                  {categoryLabel(r.category)}
                  <span className="muted block">{documentTypeLabel(r.documentType)}</span>
                </td>
                <td className="num card-value">{formatMoney(r.amount)}</td>
                <td className="num">
                  {formatMoney(r.vatAmount)}
                  {/* What is under the VAT: the rate, or how much of it comes back */}
                  <span className="muted block">
                    {r.deductibleVat > 0 ? t('{{amount}} back', { amount: formatMoney(r.deductibleVat) }) : formatPercent(r.vatRate)}
                  </span>
                </td>
                <td className="card-side">
                  <StatusBadge status={r.status} />
                  {/* The number of the bank transfer is often copied, so a click on it does not open the expense */}
                  {r.companyCard && <span className="muted block">{t("Company's bank card")}</span>}
                  {r.paymentReference !== null && (
                    <span className="muted block nowrap" data-copy>
                      {r.paymentReference}
                    </span>
                  )}
                </td>
              </ClickableRow>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">{t('VAT comes back from a VAT invoice of a Lithuanian vendor or from a fuel receipt that names the company; for client entertainment, half of it.')}</p>
    </section>
  );
}
