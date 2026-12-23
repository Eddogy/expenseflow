import { describe, expect, it } from 'vitest';
import { buildResetUrl, readResetLink } from './resetLink.ts';

describe('one-time password link', () => {
  it('survives the trip through the address bar', () => {
    const link = { userId: 'a1-b2', token: 'CfDJ8+/x==&y' }; // characters that mean something in an address
    const url = new URL(buildResetUrl('https://example.test', link));

    expect(readResetLink(url.hash)).toEqual(link);
  });

  it('keeps the token out of what the browser sends', () => {
    const url = new URL(buildResetUrl('https://example.test', { userId: 'u', token: 'secret' }));

    expect(url.pathname + url.search).toBe('/reset-password');
  });

  it('refuses an incomplete link', () => {
    expect(readResetLink('')).toBeNull();
    expect(readResetLink('#user=u')).toBeNull();
  });
});
