import { describe, expect, it } from 'vitest';
import { parseListState, toSearchParams } from './useExpenseListState.ts';

// Netinkamos adreso reikšmės ignoruojamos, tinkamos – perskaitomos ir įrašomos tokios pačios.
const ids = { employees: new Set([12]), vendors: new Set([10]), projects: new Set([3]) };
const read = (query: string) => parseListState(new URLSearchParams(query), ids);

describe('parseListState', () => {
  it('perskaito tinkamus filtrus', () => {
    const { filters, page } = read('status=Atmesta&employee=12&from=2026-02-28&to=2026-11-19&page=2');
    expect(filters.status).toBe('Atmesta');
    expect(filters.employeeId).toBe(12);
    expect(filters.from).toBe('2026-02-28');
    expect(filters.to).toBe('2026-11-19');
    expect(page).toBe(2);
  });

  it('ignoruoja netikras datas', () => {
    expect(read('from=2026-02-30').filters.from).toBe('');
    expect(read('from=2026-13-01').filters.from).toBe('');
    expect(read('from=abc').filters.from).toBe('');
  });

  it('ignoruoja neegzistuojančius ir neįprastai užrašytus numerius', () => {
    expect(read('employee=99').filters.employeeId).toBeNull();
    expect(read('employee=012').filters.employeeId).toBeNull();
    expect(read('vendor=1e1').filters.vendorId).toBeNull();
  });

  it('ignoruoja nežinomą būseną, rikiavimą ir puslapį', () => {
    const { filters, page } = read('status=Ištrinta&sort=x&page=0');
    expect(filters.status).toBe('');
    expect(filters.sort).toBe('date_desc');
    expect(page).toBe(1);
  });

  it('įrašo atgal tą patį adresą (numatytosios reikšmės nerašomos)', () => {
    const query = 'status=Pateikta&project=3&from=2026-09-01';
    expect(toSearchParams(read(query)).toString()).toBe(query);
    expect(toSearchParams(read('')).toString()).toBe('');
  });
});
