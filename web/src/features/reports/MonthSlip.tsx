import { useTranslation } from 'react-i18next';
import type { MonthlyReport } from '../../api/types.ts';
import { formatAmount } from '../../lib/format.ts';
import { categoryLabel, monthName } from '../../lib/labels.ts';
import { byCategory } from './byCategory.ts';

/** The whole month as one till receipt: what was bought, the VAT and the total. */
export function MonthSlip({ report, notOver }: { report: MonthlyReport; notOver: boolean }) {
  const { t } = useTranslation();
  const people = new Set(report.rows.map((r) => r.employeeId)).size;
  return (
    <div className="slip torn month-slip" role="region" aria-label={t('Totals of the month')}>
      <p className="slip-shop">
        {monthName(report.month - 1)} {report.year}
      </p>
      <p className="slip-center">
        {t('{{count}} expenses', { count: report.rows.length })}, {t('{{count}} people', { count: people })}
      </p>
      <hr />
      {byCategory(report.rows).map((c) => (
        <Line key={c.category} label={categoryLabel(c.category)} amount={c.amount} />
      ))}
      <hr />
      <Line label={t('Excl. VAT')} amount={report.totalAmount - report.totalVat} />
      <Line label={t('VAT')} amount={report.totalVat} />
      <Line label={t('Reclaimable VAT')} amount={report.totalDeductibleVat} />
      {report.totalLostVat > 0 && <Line label={t('Lost VAT')} amount={report.totalLostVat} />}
      <hr />
      <p className="slip-line slip-total">
        <span>{t('Total')} EUR</span>
        <span>{formatAmount(report.totalAmount)}</span>
      </p>
      {/* The rest of the total is paid back to the employees */}
      {report.totalCompanyCard > 0 && <Line label={t("Company's bank card")} amount={report.totalCompanyCard} />}
      {/* The barcode means that nothing more will be added */}
      {notOver ? <p className="stamp">{t('Month not over')}</p> : <div className="slip-bars" aria-hidden="true" />}
    </div>
  );
}

function Line({ label, amount }: { label: string; amount: number }) {
  return (
    <p className="slip-line">
      <span>{label}</span>
      <span>{formatAmount(amount)}</span>
    </p>
  );
}
