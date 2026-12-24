// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors.ts';
import { renderPage } from '../../test/renderPage.tsx';

// The API client is replaced by a fake one, so that the test checks only the form and not the server.
vi.mock('../../api/client.ts', () => ({ api: { POST: vi.fn<() => void>(), GET: vi.fn<() => void>() }, ensureOk: vi.fn<() => Promise<void>>(), unwrap: vi.fn<() => Promise<unknown>>() }));

const { ensureOk, unwrap } = await import('../../api/client.ts');
const { LoginPage } = await import('./LoginPage.tsx');

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(ensureOk).mockReset();
    vi.mocked(unwrap).mockResolvedValue({ isNeeded: false, emailDomain: 'logitera.lt' });
  });

  it('a company without open registration does not offer it', async () => {
    vi.mocked(unwrap).mockResolvedValue({ isNeeded: false, emailDomain: '' });
    renderPage(<LoginPage />);

    expect(await screen.findByText('No account yet? Ask your administrator for an invitation.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull();
  });

  it('with company accounts: the button remembers the page and the language, the password stays', async () => {
    vi.mocked(unwrap).mockResolvedValue({ isNeeded: false, emailDomain: 'logitera.lt', companySignIn: 'Microsoft' });
    renderPage(<LoginPage />);

    const link = await screen.findByRole('link', { name: 'Sign in with Microsoft' });
    expect(link.getAttribute('href')).toBe('/api/v1/auth/company?from=%2F&lang=en');
    expect(screen.getByLabelText('Password')).toBeTruthy();
  });

  it('the company account did not let in: the page says why', async () => {
    renderPage(<LoginPage />, { path: '/login', url: '/login?problem=unconfirmed' });

    expect(await screen.findByText('The email of this company account is not confirmed, so we cannot tell whose it is.')).toBeTruthy();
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
