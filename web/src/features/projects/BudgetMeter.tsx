import { useTranslation } from 'react-i18next';
import { formatMoney, formatPercent } from '../../lib/format.ts';

// The used part of the budget: the browser draws <meter>, so no inline style is needed.
// The colour follows the limits: green up to 50%, amber up to 80%, red above (optimum=0).
export function BudgetMeter({ used, limit }: { used: number; limit: number }) {
  const { t } = useTranslation();
  // No budget (0): there is nothing to count a percentage from, so only the amount is shown
  if (limit <= 0) return <span className="muted">{formatMoney(used)}</span>;
  const percent = Math.round((used / limit) * 100);
  return (
    <span className="budget">
      <meter
        aria-label={t('Budget used')}
        min={0}
        max={limit}
        low={limit * 0.5}
        high={limit * 0.8}
        optimum={0}
        // Math.min: over the budget the bar is simply full (the value cannot be greater than max)
        value={Math.min(used, limit)}
      >
        {formatPercent(percent)}
      </meter>
      <span className={used > limit ? 'text-danger' : 'muted'}>
        {formatMoney(used)} ({formatPercent(percent)})
      </span>
    </span>
  );
}
