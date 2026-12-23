import { describe, expect, it } from 'vitest';
import type { ApprovalQueueItem } from '../../api/types.ts';
import { countQueueFilters, emptyQueueFilters, filterQueue } from './filterQueue.ts';

// Tvirtinimo eilės paieškos, filtrų ir rikiavimo testai (be naršyklės – tik funkcija)
const item = (over: Partial<ApprovalQueueItem>): ApprovalQueueItem => ({
  id: 1,
  expenseDate: '2026-11-20',
  employeeId: 10,
  employeeName: 'Agnė Kavaliauskienė',
  vendorName: 'Ibis Kaunas Centre',
  projectCode: 'PRJ-01',
  category: 'Apgyvendinimas',
  amount: 100,
  receiptCount: 1,
  warnings: [],
  rowVersion: 'AAAAAAAAB9E=', // išlaidos versija (R17) – testui reikšmė nesvarbi
  ...over,
});

const items = [
  item({ id: 32 }),
  item({ id: 63, expenseDate: '2026-11-18', amount: 240, vendorName: 'Radisson Blu Kaunas' }),
  item({ id: 78, expenseDate: '2026-11-25', employeeId: 11, employeeName: 'Paulius Jankauskas', vendorName: 'Oktana, UAB', category: 'Degalai', projectCode: 'PRJ-02', amount: 12.34 }),
  item({ id: 6, expenseDate: '2026-11-26', employeeId: 11, employeeName: 'Paulius Jankauskas', vendorName: 'Caffeine', category: 'Maitinimas', amount: 11.2, warnings: [{ code: 'PossibleDuplicate', message: 'Galimas dublikatas' }] }),
];
const ids = (list: readonly ApprovalQueueItem[]) => list.map((i) => i.id);

describe('filterQueue', () => {
  it('be filtrų – visos, seniausios pirmos', () => {
    expect(ids(filterQueue(items, emptyQueueFilters))).toEqual([63, 32, 78, 6]);
  });

  it('paieška be diakritikų ir keliais žodžiais', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: 'kavaliauskiene radisson' }))).toEqual([63]);
  });

  it('„#6“ – tikslus numeris, nerandamas #63', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, search: '#6' }))).toEqual([6]);
  });

  it('darbuotojas, projektas, kategorija ir tik su įspėjimais', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, employeeId: 11 }))).toEqual([78, 6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, project: 'PRJ-02' }))).toEqual([78]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, category: 'Maitinimas' }))).toEqual([6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, warningsOnly: true }))).toEqual([6]);
  });

  it('rikiavimas pagal sumą', () => {
    expect(ids(filterQueue(items, { ...emptyQueueFilters, sort: 'amountDesc' }))).toEqual([63, 32, 78, 6]);
    expect(ids(filterQueue(items, { ...emptyQueueFilters, sort: 'amountAsc' }))).toEqual([6, 78, 32, 63]);
  });

  it('skaičiuoja tik filtrus, ne rikiavimą', () => {
    expect(countQueueFilters({ ...emptyQueueFilters, sort: 'newest' })).toBe(0);
    expect(countQueueFilters({ ...emptyQueueFilters, search: 'x', warningsOnly: true })).toBe(2);
  });
});
