import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
// Tags of the active filters above a table; each can be removed separately.
export interface FilterChip {
  key: string;
  label: string; // e.g. "Vendor"
  value: string; // e.g. "Oktana, UAB"
  onRemove: () => void;
}

export function ActiveFilters({ chips, onClear }: { chips: readonly FilterChip[]; onClear: () => void }) {
  const { t } = useTranslation();
  if (chips.length === 0) return null;
  return (
    <ul className="chips" aria-label={t('Active filters')}>
      {chips.map((chip) => (
        <li key={chip.key} className="chip">
          <span className="chip-label">{chip.label}:</span> {chip.value}
          {/* A screen reader says which filter it removes, not only "remove" */}
          <button type="button" className="chip-remove" aria-label={t('Remove filter: {{label}} {{value}}', { label: chip.label, value: chip.value })} onClick={chip.onRemove}>
            <Icon name="close" />
          </button>
        </li>
      ))}
      {/* "Clear all" only when there are at least two filters */}
      {chips.length > 1 && (
        <li>
          <button type="button" className="chip-clear" onClick={onClear}>
            {t('Clear all')}
          </button>
        </li>
      )}
    </ul>
  );
}
