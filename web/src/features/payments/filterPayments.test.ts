import { describe, expect, it } from 'vitest';
import type { PaymentItem } from '../../api/types.ts';
import { countPaymentFilters, emptyPaymentFilters, filterPayments, totalCents } from './filterPayments.ts';

// „Apmokėjimų“ paieškos, filtrų ir rikiavimo testai (be naršyklės – tik funkcija)
const item = (over: Partial<PaymentItem>): PaymentItem => ({
  id: 1,
  expenseDate: '2026-11-20',
  employeeId: 10,
  employeeName: 'Agnė Kavaliauskienė',
  iban: 'LT121000011101001000',
  vendorName: 'Ibis Kaunas Centre',
  projectCode: 'PRJ-01',
  amount: 100,
  approverName: 'Eglė Petrauskienė',
  approvedAt: '2026-11-21T10:00:00Z',
  canPay: true,
  warnings: [],
  transferSentAt: null,
  rowVersion: 'AAAAAAAAB9E=',
  ...over,
});

const items = [
  item({ id: 32, amount: 0.1 }),
  item({ id: 63, expenseDate: '2026-11-18', amount: 0.2, canPay: false }),
  item({ id: 6, expenseDate: '2026-11-26', employeeId: 11, employeeName: 'Paulius Jankauskas', iban: 'LT601010012345678901', amount: 42.6, warnings: [{ code: 'PossibleDuplicate', message: 'Galimas dublikatas' }] }),
];
const ids = (list: readonly PaymentItem[]) => list.map((p) => p.id);

describe('filterPayments', () => {
  it('be filtrų – visos, seniausios pirmos', () => {
    expect(ids(filterPayments(items, emptyPaymentFilters))).toEqual([63, 32, 6]);
  });

  it('paieška pagal darbuotoją be diakritikų, pagal IBAN dalį ir tikslų numerį', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'jankauskas' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'lt6010' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: '#6' }))).toEqual([6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, search: 'petrauskiene' }))).toEqual([63, 32, 6]);
  });

  it('tik galimos apmokėti ir tik su įspėjimais', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, payableOnly: true }))).toEqual([32, 6]);
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, warningsOnly: true }))).toEqual([6]);
  });

  it('rikiavimas pagal sumą', () => {
    expect(ids(filterPayments(items, { ...emptyPaymentFilters, sort: 'amountDesc' }))).toEqual([6, 63, 32]);
  });

  it('suma skaičiuojama centais be apvalinimo klaidų', () => {
    expect(totalCents(items.slice(0, 2))).toBe(30); // 0,1 + 0,2 = 0,30, o ne 0,30000000000000004
  });

  it('skaičiuoja tik filtrus, ne rikiavimą', () => {
    expect(countPaymentFilters({ ...emptyPaymentFilters, sort: 'newest' })).toBe(0);
    expect(countPaymentFilters({ ...emptyPaymentFilters, employeeId: 11, payableOnly: true })).toBe(2);
  });
});
