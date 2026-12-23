import type { ExpenseDetails } from '@/api/types';

import { emptyExpenseForm, expenseFormFromDetails, valuesFromReceipt } from './expenseForm';

// Atmesta išlaida, kurią žmogus taisys: forma turi atsidaryti su jau išsaugotais duomenimis.
const rejected: ExpenseDetails = {
  id: 12,
  employeeId: 3,
  employeeName: 'Paulius Jankauskas',
  vendorId: 7,
  vendorName: 'Pardavėjas',
  vendorVatCode: 'LT100000000017',
  projectId: 2,
  projectCode: 'PRJ-02',
  projectName: 'Projektas',
  expenseDate: '2026-11-20',
  amount: 12.4,
  vatRate: 21,
  vatAmount: 2.15,
  category: 'Reprezentacija',
  documentType: 'KasosKvitas',
  description: 'Pietūs su klientu',
  participants: null,
  receiptNumber: 'CK-2026-0412',
  status: 'Atmesta',
  createdAt: '2026-11-20T10:00:00Z',
  updatedAt: null,
  paidAt: null,
  paymentReference: null,
  paidByName: null,
  receipts: [],
  approvals: [],
  rowVersion: 'AAAAAAAAB9E=',
  permissions: { canEdit: true, canDelete: true, canApprove: false, canPay: false, canViewReceipts: true },
};

describe('expenseFormFromDetails', () => {
  it('suma – su kableliu ir dviem skaitmenimis, kaip ją rašytų žmogus', () => {
    expect(expenseFormFromDetails(rejected).amount).toBe('12,40');
  });

  it('id ir tarifas – tekstu (taip juos laiko pasirinkimo laukai), tuščias dalyvių laukas – ne null', () => {
    const form = expenseFormFromDetails(rejected);
    expect(form.vendorId).toBe('7');
    expect(form.projectId).toBe('2');
    expect(form.vatRate).toBe('21');
    expect(form.participants).toBe('');
  });
});

describe('emptyExpenseForm', () => {
  it('nauja išlaida: data – šiandien, PVM – 21 %, laukai tušti', () => {
    const form = emptyExpenseForm('2026-12-04');
    expect(form.expenseDate).toBe('2026-12-04');
    expect(form.vatRate).toBe('21');
    expect(form.amount).toBe('');
  });
});

describe('valuesFromReceipt', () => {
  const vendors = [{ id: 7, name: 'Oktana, UAB', category: 'Degalai' }];
  const guess = { amount: 49.97, date: '2026-12-03', vendorId: 7, receiptNumber: '0412' };
  const ok = () => true;

  it('tuščia forma: užpildo sumą, datą, pardavėją, jo kategoriją ir Nr.', () => {
    const { updates, filled } = valuesFromReceipt(emptyExpenseForm('2026-12-04'), guess, vendors, '2026-12-04', ok, ok);
    expect(updates).toEqual({ amount: '49,97', expenseDate: '2026-12-03', vendorId: '7', category: 'Degalai', receiptNumber: '0412' });
    expect(filled).toEqual(['suma', 'data', 'pardavėjas', 'kategorija', 'dokumento numeris']);
  });

  it('žmogaus įvestų laukų neperrašo, netinkamos datos neįrašo', () => {
    const typed = { ...emptyExpenseForm('2026-12-04'), amount: '10,00', vendorId: '3', expenseDate: '2026-12-01' };
    const { updates } = valuesFromReceipt(typed, guess, vendors, '2026-12-04', () => false, ok);
    expect(updates).toEqual({ receiptNumber: '0412' });
  });
});
