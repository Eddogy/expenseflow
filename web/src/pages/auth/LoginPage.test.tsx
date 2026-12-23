// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors.ts';
import { renderPage } from '../../test/renderPage.tsx';

// The API client is replaced by a fake one, so that the test checks only the form and not the server.
vi.mock('../../api/client.ts', () => ({ api: { POST: vi.fn<() => void>(), GET: vi.fn<() => void>() }, ensureOk: vi.fn<() => Promise<void>>() }));

const { ensureOk } = await import('../../api/client.ts');
const { LoginPage } = await import('./LoginPage.tsx');

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(ensureOk).mockReset();
  });

  it('empty form: errors at both fields and nothing is sent', async () => {
    renderPage(<LoginPage />);

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email.')).toBeTruthy();
    expect(screen.getByText('Enter a password.')).toBeTruthy();
    expect(ensureOk).not.toHaveBeenCalled();
  });

  it('a malformed email gets a clear error', async () => {
    renderPage(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email'), 'ne-el-pastas');
    await userEvent.type(screen.getByLabelText('Password'), 'bet-koks');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('This email address is not valid.')).toBeTruthy();
    expect(ensureOk).not.toHaveBeenCalled();
  });

  it('the server refuses the password: its message is shown above the form', async () => {
    vi.mocked(ensureOk).mockRejectedValue(new ApiError(401, 'Wrong email or password.'));
    renderPage(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email'), 'paulius.jankauskas@logitera.lt');
    await userEvent.type(screen.getByLabelText('Password'), 'WrongPassword1!');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByText('Could not sign in')).toBeTruthy());
    expect(screen.getByText('Wrong email or password.')).toBeTruthy();
  });
});
