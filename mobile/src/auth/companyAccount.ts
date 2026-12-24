// The company account (Microsoft, Google) in the browser of the phone. The app never sees that password.
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

import { ApiError } from '@/api/errors';
import { currentLanguage, t, type TextKey } from '@/i18n';

/** Where the browser comes back to; the same address is written on the server (CompanySignInController). */
const RETURN_TO = 'expenseflow://sign-in';

/** Why the person was not let in: the names come from the server (CompanySignInProblem). */
const problems: Record<string, TextKey> = {
  unknown: 'This company account is not on the list of employees. Ask your administrator to add you.',
  unconfirmed: 'The email of this company account is not confirmed, so we cannot tell whose it is.',
  inactive: 'Your account is switched off. Ask your administrator.',
  unavailable: 'The company accounts do not answer now. Try later or use your password.',
};

const FAILED: TextKey = 'Signing in with the company account did not work. Try again.';

export interface CompanyAnswer {
  code: string;
  /** Only this app knows it, so the code is useless to anybody who has caught the link. */
  secret: string;
}

/** Opens the browser and waits. Null – the person closed it or changed their mind. */
export async function askCompanyAccount(server: string): Promise<CompanyAnswer | null> {
  const secret = randomText();
  const state = randomText();
  const question = new URLSearchParams({ challenge: await sha256(secret), state, lang: currentLanguage() });
  const result = await WebBrowser.openAuthSessionAsync(`${server}/api/v1/auth/company/phone?${question.toString()}`, RETURN_TO);
  if (result.type !== 'success') return null;

  const answer = new URLSearchParams(result.url.split('?')[1]);
  const code = answer.get('code');
  const problem = answer.get('problem');
  // Another state means that this is not the answer to our question: somebody else has made the link
  if (answer.get('state') !== state) throw new ApiError(401, t(FAILED));
  if (problem === 'cancelled') return null;
  if (!code) throw new ApiError(401, t(problems[problem ?? ''] ?? FAILED));
  return { code, secret };
}

function randomText(): string {
  return Array.from(Crypto.getRandomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 written the way addresses allow (Base64Url). */
async function sha256(text: string): Promise<string> {
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.BASE64 });
  return hash.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
