import { addressesToTry } from './serverAddress';
import type { components } from './schema';

type SetupStatus = components['schemas']['SetupStatus'];

export type FoundServer =
  | { kind: 'found'; address: string }
  /** ExpenseFlow is there, but nobody has finished its first start yet. */
  | { kind: 'notReady' }
  /** Something answers, but it is not ExpenseFlow. */
  | { kind: 'other' }
  | { kind: 'silent' }
  | { kind: 'notAnAddress' };

const WAIT_MS = 8_000;

/** Asks the address itself whether ExpenseFlow is there, so a typing mistake is found here and not at the sign-in. */
export async function findServer(typed: string): Promise<FoundServer> {
  const addresses = addressesToTry(typed);
  if (addresses.length === 0) return { kind: 'notAnAddress' };
  let result: FoundServer = { kind: 'silent' };
  for (const address of addresses) {
    const answer = await ask(address);
    if (answer === 'silent') continue;
    if (answer === 'other') result = { kind: 'other' };
    else return answer.isNeeded ? { kind: 'notReady' } : { kind: 'found', address };
  }
  return result;
}

async function ask(address: string): Promise<SetupStatus | 'silent' | 'other'> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), WAIT_MS);
  let response: Response;
  try {
    response = await fetch(`${address}/api/v1/setup`, { signal: limit.signal, headers: { Accept: 'application/json' } });
  } catch {
    return 'silent';
  } finally {
    clearTimeout(timer);
  }
  try {
    const body = (await response.json()) as Partial<SetupStatus> | null;
    return response.ok && typeof body?.isNeeded === 'boolean' ? { isNeeded: body.isNeeded, emailDomain: body.emailDomain ?? '' } : 'other';
  } catch {
    return 'other'; // a page and not data
  }
}
