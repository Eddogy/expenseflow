import { useTranslation } from 'react-i18next';
import type { MonthlyReport } from '../../api/types.ts';
import { formatMoney } from '../../lib/format.ts';
import { vatLossLabel } from '../../lib/labels.ts';

/** VAT that a better document would have brought back: which seller to ask for an invoice next time. */
export function LostVat({ report }: { report: MonthlyReport }) {
  const { t } = useTranslation();
  if (report.lostVat.length === 0) return null;
  return (
    <section>
      <h2 id="month-lost">{t('VAT that did not come back')}</h2>
      <div className="table-wrap" role="region" aria-labelledby="month-lost">
        <table className="data table-fit">
          <thead>
            <tr>
              <th scope="col">{t('Vendor')}</th>
              <th scope="col">{t('Why')}</th>
              <th scope="col" className="num col-from-m">{t('Expenses')}</th>
              <th scope="col" className="num">{t('VAT')}</th>
            </tr>
          </thead>
          <tbody>
            {report.lostVat.map((r) => (
              <tr key={`${r.vendorName} ${r.reason}`}>
                <th scope="row">{r.vendorName}</th>
                <td>{vatLossLabel(r.reason)}</td>
                <td className="num col-from-m">{r.expenseCount}</td>
                <td className="num">{formatMoney(r.amount)}</td>
              </tr>
            ))}
          </tbody>
          {report.lostVat.length > 1 && (
            <tfoot>
              <tr>
                <th scope="row">{t('Total')}</th>
                <td>&nbsp;</td>
                <td className="num col-from-m">{report.lostVat.reduce((sum, r) => sum + r.expenseCount, 0)}</td>
                <td className="num">{formatMoney(report.totalLostVat)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {report.month > 1 && report.yearLostVat > report.totalLostVat && (
        <p className="field-hint">{t('Since the start of the year: {{amount}}.', { amount: formatMoney(report.yearLostVat) })}</p>
      )}
    </section>
  );
}
