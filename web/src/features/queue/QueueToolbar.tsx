import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Combobox } from '../../components/Combobox.tsx';
import { parseId } from '../../lib/params.ts';
import { FilterPanel } from '../expenses/FilterPanel.tsx';
import { SearchField } from '../expenses/SearchField.tsx';
import { countQueueFilters, type QueueFilters, type QueueItem } from './filterQueue.ts';
import { isQueueSort, queueSortLabels } from './useQueueFilters.ts';

interface QueueToolbarProps {
  label: string; // for screen readers
  placeholder: string; // what the search looks through
  items: readonly QueueItem[];
  filters: QueueFilters;
  update: (patch: Partial<QueueFilters>) => void;
}

/** The search, the filters and the sorting next to the title of a queue. */
export function QueueToolbar({ label, placeholder, items, filters, update }: QueueToolbarProps) {
  const { t } = useTranslation();

  // Only the people who are in the queue now
  const people = useMemo(() => {
    const names = new Map(items.map((i) => [i.employeeId, i.employeeName]));
    return [...names].map(([id, name]) => ({ value: String(id), label: name })).sort((a, b) => a.label.localeCompare(b.label, 'lt'));
  }, [items]);

  return (
    <FilterPanel activeCount={countQueueFilters(filters)}>
      <form className="filters" aria-label={label} onSubmit={(e) => e.preventDefault()}>
        <SearchField value={filters.search} onSearch={(text) => update({ search: text })} placeholder={placeholder} />
        <Combobox label={t('Employee')} value={filters.employeeId === null ? '' : String(filters.employeeId)} options={people} onChange={(value) => update({ employeeId: parseId(value) })} />
        <label>
          {t('Sort by')}
          <select className="input" value={filters.sort} onChange={(e) => update({ sort: isQueueSort(e.target.value) ? e.target.value : 'oldest' })}>
            {Object.entries(queueSortLabels).map(([value, text]) => (
              <option key={value} value={value}>{t(text)}</option>
            ))}
          </select>
        </label>
        <label className="checkbox filters-check">
          <input type="checkbox" checked={filters.warningsOnly} onChange={(e) => update({ warningsOnly: e.target.checked })} />
          {t('Only with warnings')}
        </label>
      </form>
    </FilterPanel>
  );
}
