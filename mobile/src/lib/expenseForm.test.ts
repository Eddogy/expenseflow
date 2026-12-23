import type { ExpenseDetails } from '@/api/types';

import { emptyExpenseForm, expenseFormFromDetails, valuesFromReceipt } from './expenseForm';

// A rejected expense that is about to be corrected: the form must open with the saved data.
const rejected: ExpenseDetails = {
  id: 12,
  employeeId: 3,
  employeeName: 'Paulius Jankauskas',
  vendorId: 7,
  vendorName: 'Vendor',
  vendorVatCode: 'LT100000000017',
  projectId: 2,
  projectCode: 'PRJ-02',
  projectName: 'Project',
  expenseDate: '2026-11-20',
  amount: 12.4,
  vatRate: 21,
  vatAmount: 2.15,
  category: 'ClientEntertainment',
  documentType: 'CashReceipt',
  buyerNamed: false,
  trip: null,
  description: 'Lunch with a client',
  participants: null,
  receiptNumber: 'CK-2026-0412',
  status: 'Rejected',
  createdAt: '2026-11-20T10:00:00Z',
  updatedAt: null,
  paidAt: null,
  paymentReference: null,
  paidByName: null,
  receipts: [],
  approvals: [],
  rowVersion: 'AAAAAAAAB9E=',
  messages: [],
  waitsForAnswer: false,
  submittedAt: '2026-10-01T08:00:00Z',
  remindedAt: null,
  openPaymentOrderId: null,
  permissions: { canEdit: true, canDelete: true, canApprove: false, canAnswer: false, canRemind: false, canPay: false, canSendBack: false, canViewReceipts: true },
};

describe('expenseFormFromDetails', () => {
  it('the amount is written with two digits, the way a person would write it', () => {
    expect(expenseFormFromDetails(rejected).amount).toBe('12.40');
  });

  it('ids and the rate are texts (that is how choice fields keep them), no participants is an empty text, not null', () => {
    const form = expenseFormFromDetails(rejected);
    expect(form.vendorId).toBe('7');
    expect(form.projectId).toBe('2');
    expect(form.vatRate).toBe('21');
    expect(form.participants).toBe('');
  });
});

describe('emptyExpenseForm', () => {
  it('a new expense: today, VAT 21%, empty fields', () => {
    const form = emptyExpenseForm('2026-12-04');
    expect(form.expenseDate).toBe('2026-12-04');
    expect(form.vatRate).toBe('21');
    expect(form.amount).toBe('');
  });
});

describe('valuesFromReceipt', () => {
  const vendors = [{ id: 7, name: 'Oktana, UAB', category: 'Fuel' }];
  const guess = { amount: 49.97, date: '2026-12-03', vendorId: 7, receiptNumber: '0412' };
  const ok = () => true;

  it('an empty form: fills in the amount, the date, the vendor, its category and the number', () => {
    const { updates, filled } = valuesFromReceipt(emptyExpenseForm('2026-12-04'), guess, vendors, '2026-12-04', ok, ok);
    expect(updates).toEqual({ amount: '49.97', expenseDate: '2026-12-03', vendorId: '7', category: 'Fuel', receiptNumber: '0412' });
    expect(filled).toEqual(['amount', 'date', 'vendor', 'category', 'document number']);
  });

  it('does not replace what a person has typed and does not use a date that is not allowed', () => {
    const typed = { ...emptyExpenseForm('2026-12-04'), amount: '10,00', vendorId: '3', expenseDate: '2026-12-01' };
    const { updates } = valuesFromReceipt(typed, guess, vendors, '2026-12-04', () => false, ok);
    expect(updates).toEqual({ receiptNumber: '0412' });
  });
});
