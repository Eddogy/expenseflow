// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors.ts';
import { renderPage } from '../../test/renderPage.tsx';

// API klientas pakeičiamas netikru, kad testas tikrintų tik formą, o ne serverį.
vi.mock('../../api/client.ts', () => ({ api: { POST: vi.fn<() => void>(), GET: vi.fn<() => void>() }, ensureOk: vi.fn<() => Promise<void>>() }));

const { ensureOk } = await import('../../api/client.ts');
const { LoginPage } = await import('./LoginPage.tsx');

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(ensureOk).mockReset();
  });

  it('tuščia forma: klaidos prie abiejų laukų ir užklausa serveriui nesiunčiama', async () => {
    renderPage(<LoginPage />);

    await userEvent.click(screen.getByRole('button', { name: 'Prisijungti' }));

    expect(await screen.findByText('Įveskite el. paštą.')).toBeTruthy();
    expect(screen.getByText('Įveskite slaptažodį.')).toBeTruthy();
    expect(ensureOk).not.toHaveBeenCalled();
  });

  it('neteisingas el. pašto formatas gauna aiškią klaidą', async () => {
    renderPage(<LoginPage />);

    await userEvent.type(screen.getByLabelText('El. paštas'), 'ne-el-pastas');
    await userEvent.type(screen.getByLabelText('Slaptažodis'), 'bet-koks');
    await userEvent.click(screen.getByRole('button', { name: 'Prisijungti' }));

    expect(await screen.findByText('Neteisingas el. pašto adresas.')).toBeTruthy();
    expect(ensureOk).not.toHaveBeenCalled();
  });

  it('serveris atmeta slaptažodį: rodomas serverio pranešimas virš formos', async () => {
    vi.mocked(ensureOk).mockRejectedValue(new ApiError(401, 'Neteisingas el. paštas arba slaptažodis.'));
    renderPage(<LoginPage />);

    await userEvent.type(screen.getByLabelText('El. paštas'), 'paulius.jankauskas@expenseflow.lt');
    await userEvent.type(screen.getByLabelText('Slaptažodis'), 'Neteisingas1!');
    await userEvent.click(screen.getByRole('button', { name: 'Prisijungti' }));

    await waitFor(() => expect(screen.getByText('Nepavyko prisijungti')).toBeTruthy());
    expect(screen.getByText('Neteisingas el. paštas arba slaptažodis.')).toBeTruthy();
  });
});
