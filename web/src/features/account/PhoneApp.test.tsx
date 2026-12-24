// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage } from '../../test/renderPage.tsx';
import { PhoneApp } from './PhoneApp.tsx';

const answer = (status: number, type: string) => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status, headers: { 'Content-Type': type } }))));

describe('PhoneApp', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers the app and names the address to enter', async () => {
    answer(200, 'application/vnd.android.package-archive');
    renderPage(<PhoneApp />);
    expect((await screen.findByRole('link', { name: 'Download for Android' })).getAttribute('href')).toBe('/downloads/expenseflow.apk');
    expect(screen.getByText(window.location.host)).toBeTruthy();
  });

  it.each([
    [404, 'text/html'],
    [200, 'text/html'], // the development server shows the website instead of a missing file
  ])('shows nothing when there is no app (%i %s)', async (status, type) => {
    answer(status, type);
    renderPage(<PhoneApp />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole('link')).toBeNull();
  });
});
