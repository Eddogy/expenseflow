// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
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
  vatRate: '21',
  vatAmount: '',
  receiptNumber: 'CK-2026-0001',
  description: 'Fuel for a business trip',
  participants: '',
};

describe('ExpenseForm', () => {
  it('a date 91 or more days ago: shows the error, moves the focus to the date and sends nothing', async () => {
    const onSubmit = vi.fn<() => void>();
    // jsdom has no matchMedia, and DateField uses it to choose the look of the calendar
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    renderPage(
      <ExpenseForm
        defaultValues={empty}
        vendors={[{ id: 1, name: 'Oktana, UAB', category: 'Fuel' }]}
        projects={[{ id: 1, code: 'PRJ-1', name: 'Project', startDate: '2026-01-01', endDate: null }]}
        today="2026-11-28"
        hireDate="2020-01-01"
        originalDate={null}
        submitLabel="Submit"
        cancelTo="/expenses"
        onSubmit={onSubmit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('The date cannot be more than 90 days ago.')).toBeTruthy();
    // scrollToFirstError focuses after ~150 ms; waitFor waits for it
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
