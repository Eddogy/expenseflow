// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../../test/renderPage.tsx';
import { VendorFormPage } from './VendorFormPage.tsx';

// The vendor form (regex checks). The API client is replaced by a fake one: if the form tried to send wrong data, the test would see it.
vi.mock('../../api/client.ts', () => ({ api: { POST: vi.fn<() => void>(), PUT: vi.fn<() => void>(), GET: vi.fn<() => void>() }, unwrap: vi.fn<() => Promise<void>>() }));
const { unwrap } = await import('../../api/client.ts');

describe('VendorFormPage', () => {
  it('empty form: errors at every required field and nothing is sent', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The name must be 2 to 100 characters long.')).toBeTruthy();
    expect(screen.getByText('Enter the VAT number.')).toBeTruthy();
    expect(screen.getByText('Enter the company code.')).toBeTruthy();
    expect(screen.getByText('The city must be 2 to 50 characters long.')).toBeTruthy();
    expect(unwrap).not.toHaveBeenCalled();
  });

  it('a Lithuanian VAT number with too few digits is refused', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.type(screen.getByLabelText(/VAT number/), 'LT12345');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('VAT number: LT and 9 or 12 digits.')).toBeTruthy();
  });

  it('a company code with letters is refused for a Lithuanian vendor', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.type(screen.getByLabelText(/VAT number/), 'LT100000001');
    await userEvent.type(screen.getByLabelText(/Company code/), '1000ABC01');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The company code has 9 digits.')).toBeTruthy();
  });

  it('a wrong id in the address gives "Page not found", not an empty new-vendor form', () => {
    renderPage(<VendorFormPage />, { path: '/vendors/:id/edit', url: '/vendors/abc/edit' });

    expect(screen.getByText('Page not found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
