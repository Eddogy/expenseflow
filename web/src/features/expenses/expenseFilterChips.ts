import type { FilterChip } from '../../components/ActiveFilters.tsx';
import type { ExpenseFilters } from './filterExpenses.ts';

// ============================================================================
// expenseFilterChips.ts – iš išlaidų filtrų padaro „žymių“ sąrašą (ActiveFilters). Būsena žymės negauna: ji ir taip
// matoma skirtukuose virš lentelės. Pavadinimus (darbuotojo, pardavėjo, projekto) paduoda puslapis, nes tik jis juos žino.
// ============================================================================
export function expenseFilterChips(
  filters: ExpenseFilters,
  update: (patch: Partial<ExpenseFilters>) => void,
  names: { employee?: (id: number) => string; vendor?: (id: number) => string; project?: (id: number) => string },
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (filters.search.trim() !== '') chips.push({ key: 'q', label: 'Paieška', value: filters.search.trim(), onRemove: () => update({ search: '' }) });
  if (filters.employeeId !== null && names.employee)
    chips.push({ key: 'employee', label: 'Darbuotojas', value: names.employee(filters.employeeId), onRemove: () => update({ employeeId: null }) });
  if (filters.vendorId !== null && names.vendor)
    chips.push({ key: 'vendor', label: 'Pardavėjas', value: names.vendor(filters.vendorId), onRemove: () => update({ vendorId: null }) });
  if (filters.projectId !== null && names.project)
    chips.push({ key: 'project', label: 'Projektas', value: names.project(filters.projectId), onRemove: () => update({ projectId: null }) });
  if (filters.from !== '') chips.push({ key: 'from', label: 'Nuo', value: filters.from, onRemove: () => update({ from: '' }) });
  if (filters.to !== '') chips.push({ key: 'to', label: 'Iki', value: filters.to, onRemove: () => update({ to: '' }) });
  return chips;
}
