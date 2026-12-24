import { fetchMock, jsonResponse } from '@/testing/fetchMock';

import { findServer } from './findServer';

/** Answers by address; an address that is not listed does not answer at all. */
function servers(answers: Record<string, () => Response>) {
  fetchMock.mockImplementation((input) => {
    const answer = answers[String(input)];
    return answer ? Promise.resolve(answer()) : Promise.reject(new TypeError('Network request failed'));
  });
}

const ready = () => jsonResponse({ isNeeded: false, emailDomain: 'logitera.lt' });

describe('findServer', () => {
  it('finds ExpenseFlow at the typed address', async () => {
    servers({ 'https://expenses.company.lt/api/v1/setup': ready });
    expect(await findServer('expenses.company.lt/login')).toEqual({ kind: 'found', address: 'https://expenses.company.lt' });
  });

  it('in the office network goes on to http when https does not answer', async () => {
    servers({ 'http://192.168.1.20:8080/api/v1/setup': ready });
    expect(await findServer('192.168.1.20:8080')).toEqual({ kind: 'found', address: 'http://192.168.1.20:8080' });
  });

  it('tells apart a server that is not set up, another page and silence', async () => {
    servers({
      'https://new.company.lt/api/v1/setup': () => jsonResponse({ isNeeded: true, emailDomain: '' }),
      'https://shop.lt/api/v1/setup': () => new Response('<html></html>', { status: 200 }),
      'https://api.other.lt/api/v1/setup': () => jsonResponse({ message: 'Not found' }, 404),
    });
    expect(await findServer('new.company.lt')).toEqual({ kind: 'notReady' });
    expect(await findServer('shop.lt')).toEqual({ kind: 'other' });
    expect(await findServer('api.other.lt')).toEqual({ kind: 'other' });
    expect(await findServer('nobody.lt')).toEqual({ kind: 'silent' });
    expect(await findServer('not an address')).toEqual({ kind: 'notAnAddress' });
  });
});
