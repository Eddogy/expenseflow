import { useSearchParams } from 'react-router';
import type { TextKey } from '../../i18n/index.ts';
import { parseId } from '../../lib/params.ts';
import type { QueueFilters, QueueSort } from './filterQueue.ts';

export const queueSortLabels: Record<QueueSort, TextKey> = {
  oldest: 'Oldest first',
  newest: 'Newest first',
  amountDesc: 'Highest amount',
  amountAsc: 'Lowest amount',
};

export const isQueueSort = (v: string | null): v is QueueSort => v !== null && v in queueSortLabels;

/** The filters live in the address, so that they survive "Back". replace: true – typed letters do not add "Back" steps. */
export function useQueueFilters() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort');
  const filters: QueueFilters = {
    search: params.get('q') ?? '',
    employeeId: parseId(params.get('emp') ?? ''),
    warningsOnly: params.get('warn') === '1',
    sort: isQueueSort(sort) ? sort : 'oldest',
  };

  const update = (patch: Partial<QueueFilters>) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    // Only what is set goes to the address, so an address without filters stays short
    if (next.search.trim() !== '') p.set('q', next.search);
    if (next.employeeId !== null) p.set('emp', String(next.employeeId));
    if (next.warningsOnly) p.set('warn', '1');
    if (next.sort !== 'oldest') p.set('sort', next.sort);
    setParams(p, { replace: true });
  };
  return { filters, update };
}
