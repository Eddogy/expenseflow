import { t } from '../../i18n/index.ts';
import type { FilterChip } from '../../components/ActiveFilters.tsx';
import type { ExpenseFilters } from './filterExpenses.ts';

// Filters → a list of tags (ActiveFilters). The status gets no tag, because the tabs show it.
export function expenseFilterChips(
  filters: ExpenseFilters,
  update: (patch: Partial<ExpenseFilters>) => void,
  names: { employee?: (id: number) => string; vendor?: (id: number) => string; project?: (id: number) => string },
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: t('Search'), value: filters.search.trim(), onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null && names.employee)
    chips.push({ key: 'employee', label: t('Employee'), value: names.employee(filters.employeeId), onRemove: () => update({ employeeId: null }) });
  if (filters.vendorId !== null && names.vendor)
    chips.push({ key: 'vendor', label: t('Vendor'), value: names.vendor(filters.vendorId), onRemove: () => update({ vendorId: null }) });
  if (filters.projectId !== null && names.project)
    chips.push({ key: 'project', label: t('Project'), value: names.project(filters.projectId), onRemove: () => update({ projectId: null }) });
  if (filters.from !== '') chips.push({ key: 'from', label: t('From'), value: filters.from, onRemove: () => update({ from: '' }) });
  if (filters.to !== '') chips.push({ key: 'to', label: t('To'), value: filters.to, onRemove: () => update({ to: '' }) });
  return chips;
}
