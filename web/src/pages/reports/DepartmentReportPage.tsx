import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { departmentReportQuery } from '../../api/queries.ts';
import type { ExpenseStatus } from '../../api/types.ts';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { pivotByEmployee, type Pivot } from '../../features/reports/pivot.ts';
import { currentYearLt, formatMoney } from '../../lib/format.ts';
import { monthNames, monthShort } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';

// P10: skyriaus suvestinė vadovui – tik pavaldinių išlaidos (R2, NF18) pagal būsenas ir mėnesius.
// Sumas skaičiuoja serveris (GROUP BY), lentelę „darbuotojai × mėnesiai“ sudeda pivot.ts; metai – adrese.

// Stulpeliai pagal išlaidos kelią: pateikta → patvirtinta → apmokėta; atmesta – gale
const statusColumns: readonly ExpenseStatus[] = ['Pateikta', 'Patvirtinta', 'Apmoketa', 'Atmesta'];

export function DepartmentReportPage() {
  const [params, setParams] = useSearchParams();
  const thisYear = currentYearLt();
  // Einamieji ir dveji ankstesni metai; kita adreso reikšmė keičiama einamaisiais
  const years = [thisYear, thisYear - 1, thisYear - 2];
  // Tik skaitmenys: Number('2.026e3') būtų 2026
  const requested = parseId(params.get('year') ?? '') ?? 0;
  const year = years.includes(requested) ? requested : thisYear;

  const query = useQuery(departmentReportQuery(year));
  const pivot = query.data ? pivotByEmployee(query.data) : null;

  return (
    <>
      <PageHeader
        title="Skyriaus suvestinė"
        subtitle={pivot === null || pivot.rows.length === 0 ? 'Pavaldinių išlaidos pagal būsenas ir mėnesius' : `Iš viso ${formatMoney(pivot.grandTotal)} (be atmestų)`}
        actions={
          <form className="period" aria-label="Laikotarpis" onSubmit={(e) => e.preventDefault()}>
            <select className="input" aria-label="Metai" value={year} onChange={(e) => setParams({ year: e.target.value })}>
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
      {pivot !== null && (pivot.rows.length === 0 ? <Empty>{year} m. pavaldinių išlaidų nėra.</Empty> : <Tables summary={pivot} />)}
    </>
  );
}

function Tables({ summary }: { summary: Pivot }) {
  return (
    <>
      <h2 className="section-title">Išlaidos pagal būsenas</h2>
      <div className="table-wrap" role="region" aria-label="Išlaidos pagal būsenas">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Darbuotojas</th>
              {statusColumns.map((s) => (
                <th key={s} scope="col" className="num">
                  <StatusBadge status={s} />
                </th>
              ))}
              <th scope="col" className="num">
                Patvirtinta suma
              </th>
              <th scope="col" className="num">
                Apmokėta suma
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
              <th scope="row">Iš viso</th>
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
      <p className="field-hint">Patvirtinta suma – vadovo patvirtintos, bet dar neapmokėtos išlaidos.</p>

      <h2 className="section-title">Sumos pagal mėnesius (be atmestų)</h2>
      <div className="table-wrap" role="region" aria-label="Sumos pagal mėnesius">
        <table className="data pivot">
          <thead>
            <tr>
              <th scope="col">Darbuotojas</th>
              {monthNames.map((m, i) => (
                <th key={m} scope="col" className="num">
                  <abbr title={m}>{monthShort[i]}</abbr>
                </th>
              ))}
              <th scope="col" className="num">
                Iš viso
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr key={row.employeeId}>
                <th scope="row">{row.employeeName}</th>
                {row.months.map((amount, i) => (
                  <td key={monthNames[i]} className="num">
                    {amount > 0 ? formatMoney(amount) : '–'}
                  </td>
                ))}
                <td className="num strong">{formatMoney(row.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Iš viso</th>
              {summary.monthTotals.map((amount, i) => (
                <td key={monthNames[i]} className="num strong">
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
