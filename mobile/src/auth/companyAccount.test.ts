import * as WebBrowser from 'expo-web-browser';
import { createHash } from 'node:crypto';

import { askCompanyAccount } from './companyAccount';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

// The real module lives in the phone; Node counts the same hash
jest.mock('expo-crypto', () => {
  const node = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    CryptoEncoding: { BASE64: 'base64' },
    getRandomBytes: (count: number) => new Uint8Array(node.randomBytes(count)),
    digestStringAsync: async (_algorithm: string, text: string) => node.createHash('sha256').update(text).digest('base64'),
  };
});

const browser = jest.mocked(WebBrowser.openAuthSessionAsync);

/** The browser comes back with this answer; it gets what the app has asked. */
function comesBack(answer: (asked: URLSearchParams) => Record<string, string>) {
  browser.mockImplementation(async (url) => ({
    type: 'success',
    url: `expenseflow://sign-in?${new URLSearchParams(answer(new URL(url).searchParams)).toString()}`,
  }));
}

describe('the company account in the browser of the phone', () => {
  it('sends only the hash of the secret and gets a code', async () => {
    let asked = new URLSearchParams();
    comesBack((question) => {
      asked = question;
      return { code: 'C1', state: question.get('state') ?? '' };
    });

    const answer = await askCompanyAccount('https://expenses.company.lt');

    expect(browser.mock.lastCall?.[0]).toMatch(/^https:\/\/expenses\.company\.lt\/api\/v1\/auth\/company\/phone\?/);
    expect(answer?.code).toBe('C1');
    expect(asked.get('challenge')).toBe(createHash('sha256').update(answer?.secret ?? '').digest('base64url'));
    expect(asked.toString()).not.toContain(answer?.secret);
  });

  it('a link somebody else has made is refused', async () => {
    comesBack(() => ({ code: 'C1', state: 'not-ours' }));

    await expect(askCompanyAccount('https://expenses.company.lt')).rejects.toThrow('Signing in with the company account did not work. Try again.');
  });

  it('says why the person was not let in', async () => {
    comesBack((asked) => ({ problem: 'inactive', state: asked.get('state') ?? '' }));

    await expect(askCompanyAccount('https://expenses.company.lt')).rejects.toThrow('Your account is switched off. Ask your administrator.');
  });

  it.each([
    ['closed the browser', () => browser.mockResolvedValue({ type: 'cancel' } as WebBrowser.WebBrowserAuthSessionResult)],
    ['pressed "go back"', () => comesBack((asked) => ({ problem: 'cancelled', state: asked.get('state') ?? '' }))],
  ])('the person %s: nothing happens', async (_what, does) => {
    does();

    expect(await askCompanyAccount('https://expenses.company.lt')).toBeNull();
  });
});
