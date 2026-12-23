import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCookie, xsrfHeaders } from './client.ts';

// The CSRF header: sent with requests that change something, not with reading.
// The tests run without a browser, so `document` is replaced by a plain object with the cookie text.

function withCookie(cookie: string) {
  vi.stubGlobal('document', { cookie });
}

describe('xsrfHeaders', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('adds the token from the cookie to a request that changes data', () => {
    withCookie('a=1; XSRF-TOKEN=abc%3D123');
    expect(readCookie('XSRF-TOKEN')).toBe('abc=123');
    expect(xsrfHeaders('POST')).toEqual({ 'X-XSRF-TOKEN': 'abc=123' });
    expect(xsrfHeaders('delete')).toEqual({ 'X-XSRF-TOKEN': 'abc=123' });
  });

  it('adds nothing to a request that only reads', () => {
    withCookie('XSRF-TOKEN=abc');
    expect(xsrfHeaders('GET')).toEqual({});
  });

  it('sends no header without the cookie', () => {
    withCookie('a=1');
    expect(xsrfHeaders('POST')).toEqual({});
  });
});
