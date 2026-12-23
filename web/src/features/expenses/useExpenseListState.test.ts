import { describe, expect, it } from 'vitest';
import { parseListState, toSearchParams } from './useExpenseListState.ts';

// Invalid values in the address are ignored, valid ones are read and written back the same.
const ids = { employees: new Set([12]), vendors: new Set([10]), projects: new Set([3]) };
const read = (query: string) => parseListState(new URLSearchParams(query), ids);

describe('parseListState', () => {
  it('reads valid filters', () => {
    const { filters, page } = read('status=Rejected&employee=12&from=2026-02-28&to=2026-11-19&page=2');
    expect(filters.status).toBe('Rejected');
    expect(filters.employeeId).toBe(12);
    expect(filters.from).toBe('2026-02-28');
    expect(filters.to).toBe('2026-11-19');
    expect(page).toBe(2);
  });

  it('ignores dates that do not exist', () => {
    expect(read('from=2026-02-30').filters.from).toBe('');
    expect(read('from=2026-13-01').filters.from).toBe('');
    expect(read('from=abc').filters.from).toBe('');
  });

  it('ignores numbers that do not exist or are written unusually', () => {
    expect(read('employee=99').filters.employeeId).toBeNull();
    expect(read('employee=012').filters.employeeId).toBeNull();
    expect(read('vendor=1e1').filters.vendorId).toBeNull();
  });

  it('ignores an unknown status, sorting and page', () => {
    const { filters, page } = read('status=Deleted&sort=x&page=0');
    expect(filters.status).toBe('');
    expect(filters.sort).toBe('date_desc');
    expect(page).toBe(1);
  });

  it('writes back the same address, leaving out the defaults', () => {
    const query = 'status=Submitted&project=3&from=2026-09-01';
    expect(toSearchParams(read(query)).toString()).toBe(query);
    expect(toSearchParams(read('')).toString()).toBe('');
  });
});
