import { statusLabels } from '../../lib/labels.ts';
import type { ExpenseStatus } from '../../api/types.ts';

// Būsenų skirtukai su skaičiais (Visos 72 · Pateikta 28 …); skaičiai paiso kitų filtrų.
// Tai vieno pasirinkimo grupė, todėl – radijo mygtukai: klaviatūra ir prieinamumas iš naršyklės.
const order: readonly ExpenseStatus[] = ['Pateikta', 'Patvirtinta', 'Atmesta', 'Apmoketa'];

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
  const tabs: { value: ExpenseStatus | ''; label: string; count: number }[] = [
    { value: '', label: 'Visos', count: total },
    ...order.map((status) => ({ value: status, label: statusLabels[status], count: counts[status] })),
  ];

  return (
    <fieldset className="status-tabs">
      <legend className="visually-hidden">Būsena</legend>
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
