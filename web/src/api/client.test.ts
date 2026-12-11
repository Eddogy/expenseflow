import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCookie, xsrfHeaders } from './client.ts';

// CSRF antraštė: keičiančioms užklausoms dedama, skaitymo – ne.
// Testai veikia be naršyklės, todėl `document` pakeičiame paprastu objektu su slapukų tekstu.

function withCookie(cookie: string) {
  vi.stubGlobal('document', { cookie });
}

describe('xsrfHeaders', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keičiančiai užklausai prideda žetoną iš slapuko', () => {
    withCookie('a=1; XSRF-TOKEN=abc%3D123');
    expect(readCookie('XSRF-TOKEN')).toBe('abc=123');
    expect(xsrfHeaders('POST')).toEqual({ 'X-XSRF-TOKEN': 'abc=123' });
    expect(xsrfHeaders('delete')).toEqual({ 'X-XSRF-TOKEN': 'abc=123' });
  });

  it('skaitymo užklausai antraštės nededa', () => {
    withCookie('XSRF-TOKEN=abc');
    expect(xsrfHeaders('GET')).toEqual({});
  });

  it('be slapuko antraštės nėra', () => {
    withCookie('a=1');
    expect(xsrfHeaders('POST')).toEqual({});
  });
});
