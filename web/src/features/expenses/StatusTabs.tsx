import { useTranslation } from 'react-i18next';
import { statusLabel } from '../../lib/labels.ts';
import type { ExpenseStatus } from '../../api/types.ts';

// Status tabs with numbers (All 72 · Submitted 28 …); the numbers respect the other filters.
// It is a choice of one, so these are radio buttons: the browser provides the keyboard and accessibility.
const order: readonly ExpenseStatus[] = ['Submitted', 'Approved', 'Rejected', 'Paid'];

export function StatusTabs({
  value,
  counts,
  total,
  onChange,
}: {
  value: ExpenseStatus | '';
  counts: Record<ExpenseStatus, number>;
  total: number;
  onChange: (status: ExpenseStatus | '') => void;
}) {
  const { t } = useTranslation();
  const tabs: { value: ExpenseStatus | ''; label: string; count: number }[] = [
    { value: '', label: t('Any'), count: total },
    ...order.map((status) => ({ value: status, label: statusLabel(status), count: counts[status] })),
  ];

  return (
    <fieldset className="status-tabs">
      <legend className="visually-hidden">{t('Status')}</legend>
      {tabs.map((tab) => (
        <label key={tab.value} className="status-tab">
          <input type="radio" name="status" className="visually-hidden" checked={value === tab.value} onChange={() => onChange(tab.value)} />
          <span className="status-tab-face">
            {tab.label} <span className="status-tab-count">{tab.count}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
