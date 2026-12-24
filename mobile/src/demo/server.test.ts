import { reach } from '@/api/reach';

import type { Question } from './messages';
import { askDemonstration, connect, DEMONSTRATION, hear, isDemonstration, stopped } from './server';

// The page is played by the test: what the app runs in it is caught here, and the answers are said by hand.
const asked: Question[] = [];
let close: () => void;

beforeEach(() => {
  asked.length = 0;
  close = connect((script) => asked.push(JSON.parse(/^window\.ask\((.*)\);$/s.exec(script)?.[1] ?? '') as Question));
});
afterEach(() => close());

const url = `${DEMONSTRATION}/api/v1/expenses`;
const nextTurn = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the server inside the phone', () => {
  it('gets only what is meant for the made-up company', () => {
    expect(isDemonstration(url)).toBe(true);
    expect(isDemonstration('https://expenses.company.com')).toBe(false);
    expect(isDemonstration('')).toBe(false);
  });

  it('answers whoever asked, also when the answers come in another order', async () => {
    const first = reach(url);
    const second = reach(new Request(url, { method: 'POST', body: '{"amount":12.4}', headers: { Authorization: 'Bearer abc' } }));
    await nextTurn();
    const [a, b] = asked;
    expect(a).toMatchObject({ method: 'GET', url });
    expect(b).toMatchObject({ method: 'POST', text: '{"amount":12.4}', headers: { authorization: 'Bearer abc' } });

    hear(JSON.stringify({ kind: 'answer', id: b?.id, status: 201, headers: { 'Content-Type': 'application/json' }, text: '{"name":"Žukauskienė"}' }));
    hear(JSON.stringify({ kind: 'answer', id: a?.id, status: 404, headers: {}, text: '' }));
    expect(await (await second).json()).toEqual({ name: 'Žukauskienė' });
    expect((await first).status).toBe(404);
  });

  it('gives a picture back byte for byte', async () => {
    const picture = reach(url);
    await nextTurn();
    hear(JSON.stringify({ kind: 'answer', id: asked[0]?.id, status: 200, headers: { 'Content-Type': 'image/jpeg' }, base64: btoa('\x00\xff\x7f\x80') }));
    expect([...new Uint8Array(await (await picture).arrayBuffer())]).toEqual([0, 255, 127, 128]);
  });

  it('does not leave anybody waiting when the page is gone or nobody needs the answer', async () => {
    const lost = expect(reach(url)).rejects.toThrow('has stopped');
    await nextTurn();
    stopped();
    await lost;

    const limit = new AbortController();
    const late = expect(askDemonstration(url, { signal: limit.signal })).rejects.toThrow('any more');
    await nextTurn();
    limit.abort();
    await late;

    close();
    await expect(reach(url)).rejects.toThrow('does not run');
  });
});
