import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PerDiem } from '../../api/types.ts';
import { formatMoney, formatPercent } from '../../lib/format.ts';
import { shortTime } from '../../lib/time.ts';

/**
 * The calculation of a per diem, printed line by line so that anybody can check it by hand. It takes the place of the receipt
 * in the form, on the expense page and on the manager's desk.
 */
export function PerDiemSlip({ trip, children }: { trip: PerDiem; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="paper per-diem">
      <div className="slip torn">
        <p className="slip-shop">{t('Per diem')}</p>
        <p className="slip-center">{trip.countryName}</p>
        <hr />
        <p className="slip-line">
          <span>{t('Departure')}</span>
          <span>{trip.from} {shortTime(trip.leftAt)}</span>
        </p>
        <p className="slip-line">
          <span>{t('Return')}</span>
          <span>{trip.to} {shortTime(trip.backAt)}</span>
        </p>
        <hr />
        {trip.percent < 100 && (
          <p>{t('The company pays {{percent}} of the official {{rate}}', { percent: formatPercent(trip.percent), rate: formatMoney(trip.officialRate) })}</p>
        )}
        {trip.lines.map((line) => (
          <div key={String(line.isShort)}>
            <p className="slip-line">
              <span>{line.isShort ? t('{{count}} short days', { count: line.days }) : t('{{count}} full days', { count: line.days })} × {formatMoney(line.perDay)}</span>
              <span>{formatMoney(line.amount)}</span>
            </p>
            {line.isShort && <p className="per-diem-note">{t('under 4 hours, so 20% of the day')}</p>}
          </div>
        ))}
        <hr />
        <p className="slip-line slip-total">
          <span>{t('Total')}</span>
          <span>{formatMoney(trip.total)}</span>
        </p>
        {children}
      </div>
    </div>
  );
}
