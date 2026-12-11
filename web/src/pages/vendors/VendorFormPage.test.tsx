// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../../test/renderPage.tsx';
import { VendorFormPage } from './VendorFormPage.tsx';

// Pardavėjo forma (P13, regex tikrinimas). API klientas pakeičiamas netikru: jei forma klaidingai bandytų siųsti, testas tai pamatytų.
vi.mock('../../api/client.ts', () => ({ api: { POST: vi.fn<() => void>(), PUT: vi.fn<() => void>(), GET: vi.fn<() => void>() }, unwrap: vi.fn<() => Promise<void>>() }));
const { unwrap } = await import('../../api/client.ts');

describe('VendorFormPage', () => {
  it('tuščia forma: klaidos prie visų privalomų laukų, nieko nesiunčiama', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.click(screen.getByRole('button', { name: 'Išsaugoti' }));

    expect(await screen.findByText('Pavadinimas – nuo 2 iki 100 ženklų.')).toBeTruthy();
    expect(screen.getByText('Įveskite PVM mokėtojo kodą.')).toBeTruthy();
    expect(screen.getByText('Įveskite įmonės kodą.')).toBeTruthy();
    expect(screen.getByText('Miestas – nuo 2 iki 50 ženklų.')).toBeTruthy();
    expect(unwrap).not.toHaveBeenCalled();
  });

  it('lietuviškas PVM kodas su per mažai skaitmenų atmetamas (regex)', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.type(screen.getByLabelText(/PVM mokėtojo kodas/), 'LT12345');
    await userEvent.click(screen.getByRole('button', { name: 'Išsaugoti' }));

    expect(await screen.findByText('PVM kodas: LT ir 9 arba 12 skaitmenų.')).toBeTruthy();
  });

  it('įmonės kodas su raidėmis atmetamas lietuviškam pardavėjui', async () => {
    renderPage(<VendorFormPage />, { path: '/vendors/new' });

    await userEvent.type(screen.getByLabelText(/PVM mokėtojo kodas/), 'LT100000001');
    await userEvent.type(screen.getByLabelText(/Įmonės kodas/), '1000ABC01');
    await userEvent.click(screen.getByRole('button', { name: 'Išsaugoti' }));

    expect(await screen.findByText('Įmonės kodas – 9 skaitmenys.')).toBeTruthy();
  });

  it('neteisingas adreso id: „Puslapis nerastas“, o ne tuščia naujo pardavėjo forma', () => {
    renderPage(<VendorFormPage />, { path: '/vendors/:id/edit', url: '/vendors/abc/edit' });

    expect(screen.getByText('Puslapis nerastas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Išsaugoti' })).toBeNull();
  });
});
