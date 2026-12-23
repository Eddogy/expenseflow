// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../../test/renderPage.tsx';
import { ExpenseForm } from './ExpenseForm.tsx';
import type { ExpenseFormValues } from './expenseFormValues.ts';

// Datos klaida turi būti matoma: fokusas pereina į datos lauką, o ne lieka ant mygtuko apačioje.
const empty: ExpenseFormValues = {
  expenseDate: '2026-08-01', // daugiau nei 90 dienų iki „šiandien“
  vendorId: '1',
  projectId: '1',
  category: 'Degalai',
  amount: '12,10',
  documentType: 'KasosKvitas',
  vatRate: '21',
  vatAmount: '',
  receiptNumber: 'CK-2026-0001',
  description: 'Degalai kelionei',
  participants: '',
};

describe('ExpenseForm', () => {
  it('per sena data (91+ diena): rodo klaidą ir perkelia fokusą į datos lauką, nieko nesiunčia', async () => {
    const onSubmit = vi.fn<() => void>();
    // jsdom neturi matchMedia, o DateField pagal jį renkasi kalendoriaus išvaizdą
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    renderPage(
      <ExpenseForm
        defaultValues={empty}
        vendors={[{ id: 1, name: 'Oktana, UAB', category: 'Degalai' }]}
        projects={[{ id: 1, code: 'PRJ-1', name: 'Projektas', startDate: '2026-01-01', endDate: null }]}
        today="2026-11-28"
        hireDate="2020-01-01"
        originalDate={null}
        submitLabel="Pateikti"
        cancelTo="/expenses"
        onSubmit={onSubmit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Pateikti' }));

    expect(await screen.findByText('Data negali būti senesnė nei 90 dienų.')).toBeTruthy();
    // scrollToFirstError fokusuoja po ~150 ms; waitFor palaukia
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
