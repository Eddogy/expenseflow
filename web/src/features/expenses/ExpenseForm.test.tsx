// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../../test/renderPage.tsx';
import { ExpenseForm } from './ExpenseForm.tsx';
import type { ExpenseFormValues } from './expenseFormValues.ts';

// A date error must be visible: focus moves to the date field and does not stay on the button at the bottom.
const empty: ExpenseFormValues = {
  expenseDate: '2026-08-01', // more than 90 days before "today"
  vendorId: '1',
  projectId: '1',
  category: 'Fuel',
  amount: '12,10',
  documentType: 'CashReceipt',
  buyerNamed: false,
  companyCard: false,
  vatRate: '21',
  vatAmount: '',
  receiptNumber: 'CK-2026-0001',
  description: 'Fuel for a business trip',
  participants: '',
};

const company = { name: 'Logitera, UAB', code: '304159566', vatCode: 'LT100058225816', address: 'Kaunas' };
const oktana = { id: 1, name: 'Oktana, UAB', vatCode: 'LT100000001', category: 'Fuel' } as const;
const farmer = { id: 2, name: 'Farmer', vatCode: '', category: 'Meals' } as const;

function renderForm(values: Partial<ExpenseFormValues>, onSubmit: (request: unknown) => void = () => undefined) {
  // jsdom has no matchMedia, and DateField uses it to choose the look of the calendar
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  renderPage(
    <ExpenseForm
      defaultValues={{ ...empty, ...values }}
      vendors={[oktana, farmer]}
      projects={[{ id: 1, code: 'PRJ-1', name: 'Project', startDate: '2026-01-01', endDate: null }]}
      company={company}
      today="2026-11-28"
      hireDate="2020-01-01"
      originalDate={null}
      submitLabel="Submit"
      cancelTo="/expenses"
      onSubmit={onSubmit}
    />,
  );
}

describe('ExpenseForm', () => {
  it('a date 91 or more days ago: shows the error, moves the focus to the date and sends nothing', async () => {
    const onSubmit = vi.fn<() => void>();
    renderForm({}, onSubmit);

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('The date cannot be more than 90 days ago.')).toBeTruthy();
    // scrollToFirstError focuses after ~150 ms; waitFor waits for it
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a fuel receipt brings the VAT back only when the company is printed on it', async () => {
    const onSubmit = vi.fn<(request: unknown) => void>();
    renderForm({ expenseDate: '2026-11-20' }, onSubmit);
    expect(screen.getByText('€2.10 of VAT will not come back')).toBeTruthy();

    await userEvent.click(screen.getByRole('checkbox', { name: /Logitera, UAB is printed/ }));
    expect(screen.getByText('The company gets back €2.10 of VAT.')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ buyerNamed: true })));
  });

  it('another category hides that box and does not send its mark', async () => {
    const onSubmit = vi.fn<(request: unknown) => void>();
    renderForm({ expenseDate: '2026-11-20', buyerNamed: true }, onSubmit);

    await userEvent.selectOptions(screen.getByLabelText(/Category/), 'Meals');
    expect(screen.queryByRole('checkbox', { name: /is printed/ })).toBeNull();
    expect(screen.getByText('304159566', { exact: false })).toBeTruthy(); // the details for an invoice

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ buyerNamed: false })));
  });

  it('sends that the bank card of the company paid', async () => {
    const onSubmit = vi.fn<(request: unknown) => void>();
    renderForm({ expenseDate: '2026-11-20' }, onSubmit);

    await userEvent.click(screen.getByRole('checkbox', { name: /company's bank card/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ companyCard: true })));
  });

  it('a vendor without a VAT number leaves only the 0% rate, and another one brings the usual rate back', async () => {
    renderForm({});
    const rate = screen.getByLabelText<HTMLSelectElement>(/VAT rate/);
    const vendor = screen.getByRole('combobox', { name: /Vendor/ });

    await userEvent.click(vendor);
    await userEvent.click(screen.getByRole('option', { name: 'Farmer' }));
    expect([...rate.options].map((o) => o.value)).toEqual(['0']);
    expect(screen.queryByText(/of VAT/)).toBeNull();

    await userEvent.click(vendor);
    await userEvent.click(screen.getByRole('option', { name: 'Oktana, UAB' }));
    expect(rate.value).toBe('21');
  });

  it('finds a vendor by its VAT number and offers to add an unknown one', async () => {
    renderForm({});
    const vendor = screen.getByRole('combobox', { name: /Vendor/ });

    await userEvent.click(vendor);
    await userEvent.type(vendor, 'lt10000');
    expect(within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Oktana, UAB']);

    await userEvent.type(vendor, '999');
    await userEvent.click(screen.getByRole('option', { name: 'Not in the list – add by VAT number' }));
    expect(screen.getByLabelText<HTMLInputElement>("Seller's VAT number").value).toBe('lt10000999');
  });
});
