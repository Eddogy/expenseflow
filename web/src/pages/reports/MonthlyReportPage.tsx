import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router';
import { errorMessage } from '../../api/errors.ts';
import { downloadFile } from '../../api/files.ts';
import { monthlyReportQuery } from '../../api/queries.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { showToast } from '../../lib/toast.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { currentMonthLt, currentYearLt, formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabels, documentTypeLabels, monthNames } from '../../lib/labels.ts';
import { parseId } from '../../lib/params.ts';

// ============================================================================
// MonthlyReportPage.tsx – „Mėnesio ataskaita“ (P15, vaidmuo B1 – buhalteris). Vieno mėnesio patvirtintos ir apmokėtos išlaidos: suvestinė pagal skyrius ir darbuotojus, visa išlaidų
// lentelė ir atskaitomas PVM (R14: tik PVM sąskaitai faktūrai; R15: reprezentacijai – pusė). Mygtukai PDF / CSV / XML
// skirti ataskaitai atsisiųsti ar eksportuoti į buhalterinę programą – failą sukuria serveris, o naršyklė jį atsisiunčia. Metus ir mėnesį pasirenka sąrašai; pasirinkimas laikomas adrese (?year=2026&month=10).
// ============================================================================

// Failų formatai: PDF – skaitymui ir archyvui; CSV ir XML – importui į buhalterinę programą. Failą kiekvienam formatui
// sukuria serveris: PDF – ataskaitos adresas, CSV ir XML – eksporto adresas su formato pavadinimu.
const reportFiles = ['PDF', 'CSV', 'XML'] as const;
type ReportFile = (typeof reportFiles)[number];
const fileUrl = (format: ReportFile, year: number, month: number) =>
  format === 'PDF' ? `/api/v1/reports/monthly/pdf?year=${year}&month=${month}` : `/api/v1/exports/monthly/${format.toLowerCase()}?year=${year}&month=${month}`;

export function MonthlyReportPage() {
  const location = useLocation(); // išlaidos puslapis pagal tai žinos, kur grąžinti (lib/backTarget.ts)
  const [params, setParams] = useSearchParams();

  // Metai: einamieji ir dveji ankstesni (kaip skyriaus suvestinėje). Mėnuo: 1–12. Bet kokia kita adreso reikšmė
  // (?month=13, ?year=abc) tyliai keičiama numatyta – redaguojant adresą puslapio „sulaužyti“ negalima.
  const thisYear = currentYearLt();
  const years = [thisYear, thisYear - 1, thisYear - 2];
  // Tik skaitmenys be nulio priekyje (kaip lib/params.ts): Number('1e1') būtų 10, o „?month=1e1“ – ne mėnuo
  const requestedYear = parseId(params.get('year') ?? '') ?? 0;
  const requestedMonth = parseId(params.get('month') ?? '') ?? 0;
  const year = years.includes(requestedYear) ? requestedYear : thisYear;
  const month = requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : currentMonthLt();

  const query = useQuery(monthlyReportQuery(year, month));
  const report = query.data;

  // Atsisiuntimas: fetch su slapuku, atsakymas – failas (blob), kurį naršyklė išsaugo. Klaida (pvz., 403) rodoma virš lentelės
  // Failą sudaro serveris (PDF – kelias sekundes), todėl mygtukas rodo „Ruošiama…“ su sukimosi ženklu, o pabaigoje –
  // pranešimas apačioje: naudotojas mato, kad kažkas vyksta, ir žino, kad failas atsisiųstas
  const download = useMutation({
    mutationFn: (format: ReportFile) => downloadFile(fileUrl(format, year, month)),
    onSuccess: (_data, format) => showToast(`${format} failas atsisiųstas.`),
    onError: (error) => showToast(`Failo atsisiųsti nepavyko: ${errorMessage(error)}`, 'danger'),
  });

  // Keičiant tik vieną sąrašą, kitas išlaiko dabartinę reikšmę (perrašome abu į adresą)
  function changePeriod(next: { year?: number; month?: number }) {
    setParams({ year: String(next.year ?? year), month: String(next.month ?? month) });
  }

  return (
    <>
      {/* Laikotarpis (mėnuo ir metai) ir atsisiuntimai – antraštės juostoje. Paantraštės „2026 m. lapkritis“ nebereikia:
          tą patį rodo pasirinkimo laukai šalia. */}
      <PageHeader
        title="Mėnesio ataskaita"
        actions={
          <>
            <form className="period" aria-label="Laikotarpis" onSubmit={(e) => e.preventDefault()}>
              <select className="input" aria-label="Mėnuo" value={month} onChange={(e) => changePeriod({ month: Number(e.target.value) })}>
                {monthNames.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <select className="input" aria-label="Metai" value={year} onChange={(e) => changePeriod({ year: Number(e.target.value) })}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </form>
            {reportFiles.map((format) => {
              const busy = download.isPending && download.variables === format; // būtent šis failas ruošiamas
              return (
                <button key={format} type="button" className={busy ? 'btn btn-ghost is-busy' : 'btn btn-ghost'} aria-busy={busy} disabled={download.isPending || report === undefined} onClick={() => download.mutate(format)}>
                  {busy ? 'Ruošiama…' : format}
                </button>
              );
            })}
          </>
        }
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {report === undefined ? null : report.rows.length === 0 ? (
        <Empty>Šį mėnesį patvirtintų ar apmokėtų išlaidų nėra.</Empty>
      ) : (
        <>
          <h2 className="section-title">Suvestinė pagal skyrius ir darbuotojus</h2>
          <div className="table-wrap" role="region" aria-label="Suvestinė pagal skyrius ir darbuotojus">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Skyrius / darbuotojas</th>
                  <th scope="col" className="num">
                    Išlaidų sk.
                  </th>
                  <th scope="col" className="num">
                    Suma
                  </th>
                  <th scope="col" className="num">
                    PVM
                  </th>
                  <th scope="col" className="num">
                    Atskaitomas PVM
                  </th>
                </tr>
              </thead>
              {/* Kiekvienas skyrius – savo <tbody>: pirma skyriaus suma, po ja – jo darbuotojai (įtraukti į dešinę) */}
              {report.departments.map((d) => (
                <tbody key={d.department}>
                  <tr className="subtotal">
                    <th scope="row">{d.department}</th>
                    <td className="num">{d.expenseCount}</td>
                    <td className="num">{formatMoney(d.amount)}</td>
                    <td className="num">{formatMoney(d.vatAmount)}</td>
                    <td className="num">{formatMoney(d.deductibleVat)}</td>
                  </tr>
                  {d.employees.map((e) => (
                    <tr key={e.employeeId}>
                      <th scope="row" className="indent">
                        {e.employeeName}
                      </th>
                      <td className="num">{e.expenseCount}</td>
                      <td className="num">{formatMoney(e.amount)}</td>
                      <td className="num">{formatMoney(e.vatAmount)}</td>
                      <td className="num">{formatMoney(e.deductibleVat)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot>
                <tr>
                  <th scope="row">Iš viso</th>
                  <td className="num strong">{report.rows.length}</td>
                  <td className="num strong">{formatMoney(report.totalAmount)}</td>
                  <td className="num strong">{formatMoney(report.totalVat)}</td>
                  <td className="num strong">{formatMoney(report.totalDeductibleVat)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <h2 className="section-title">Išlaidos</h2>
          <div className="table-wrap" role="region" aria-label="Mėnesio išlaidų lentelė">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Nr.</th>
                  <th scope="col">Data</th>
                  <th scope="col">Darbuotojas</th>
                  <th scope="col">Pardavėjas</th>
                  <th scope="col">Projektas</th>
                  <th scope="col">Kategorija</th>
                  <th scope="col">Dokumentas</th>
                  <th scope="col" className="num">
                    Suma
                  </th>
                  <th scope="col" className="num">
                    PVM
                  </th>
                  <th scope="col" className="num">
                    Atskaitomas PVM
                  </th>
                  <th scope="col">Būsena</th>
                  <th scope="col">Mokėjimo Nr.</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <ClickableRow key={r.expenseId} to={`/expenses/${r.expenseId}`} state={cameFrom(location)}>
                    <td>
                      <Link to={`/expenses/${r.expenseId}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${r.expenseId}`}>
                        #{r.expenseId}
                      </Link>
                    </td>
                    <td className="nowrap">{formatDate(r.expenseDate)}</td>
                    <td>
                      {r.employeeName}
                      <span className="muted block">{r.department}</span>
                    </td>
                    <td>
                      {r.vendorName}
                      <span className="muted block">{r.vendorVatCode}</span>
                    </td>
                    <td className="nowrap">{r.projectCode}</td>
                    <td>{categoryLabels[r.category]}</td>
                    <td>{documentTypeLabels[r.documentType]}</td>
                    <td className="num">{formatMoney(r.amount)}</td>
                    <td className="num">
                      {formatMoney(r.vatAmount)}
                      <span className="muted block">{r.vatRate} %</span>
                    </td>
                    <td className="num">{formatMoney(r.deductibleVat)}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="nowrap" data-copy>{r.paymentReference ?? '–'}</td>
                  </ClickableRow>
                ))}
              </tbody>
              {/* „Iš viso“ eilutės čia nėra – tos pačios sumos jau yra suvestinės lentelės viršuje (eilutė „Iš viso“) */}
            </table>
          </div>
          <p className="field-hint">Atskaitomas PVM – tik iš PVM sąskaitų faktūrų; reprezentacijai – 50 %.</p>
        </>
      )}
    </>
  );
}
