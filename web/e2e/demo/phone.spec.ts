import { expect, test } from '@playwright/test';
import type { PhoneQuestion, ToPhone } from '../../src/demo/messages.ts';
import { todayLt } from '../helpers.ts';

// The page the Android app opens out of sight when it has no server of its own. The test takes the place of the app:
// it asks the same way, and hears the answers where the app would.

type Heard = Extract<ToPhone, { kind: 'answer' }>;

declare const window: {
  ask: (question: PhoneQuestion) => Promise<void>;
  heard: ToPhone[];
  ReactNativeWebView: { postMessage: (text: string) => void };
};

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('the phone app gets its server from here: signing in, a new expense and its photo', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    window.heard = [];
    window.ReactNativeWebView = { postMessage: (text) => void window.heard.push(JSON.parse(text) as ToPhone) };
  });
  await page.goto('./phone.html');
  await expect.poll(() => page.evaluate(() => window.heard.at(-1)?.kind), { timeout: 60_000 }).toBe('ready');
  const ready = await page.evaluate(() => window.heard.at(-1));
  if (ready?.kind !== 'ready') throw new Error('The server is not ready.');
  expect(ready.today).toBe(todayLt()); // people photograph receipts of today

  let id = 0;
  const ask = async (method: string, path: string, more: Partial<PhoneQuestion> = {}): Promise<Heard> => {
    const question: PhoneQuestion = { id: ++id, method, url: `${baseURL}api/v1/${path}`, headers: {}, ...more };
    await page.evaluate((q) => window.ask(q), question);
    const answer = await page.waitForFunction((n) => window.heard.find((m) => m.kind === 'answer' && m.id === n), id);
    return (await answer.jsonValue()) as Heard;
  };
  const json = <T>(answer: Heard) => JSON.parse('text' in answer ? answer.text : '') as T;
  const send = (body: unknown) => ({ headers: { 'Content-Type': 'application/json', ...signedIn }, text: JSON.stringify(body) });
  let signedIn: Record<string, string> = {};

  expect((await ask('GET', 'expenses')).status).toBe(401);
  const token = await ask('POST', 'auth/token', send({ email: 'paulius.jankauskas@logitera.lt', password: ready.password }));
  expect(token.status).toBe(200);
  signedIn = { Authorization: `Bearer ${json<{ accessToken: string }>(token).accessToken}` };

  const mine = json<{ items: unknown[] }>(await ask('GET', 'expenses', { headers: signedIn }));
  expect(mine.items.length).toBeGreaterThan(3);
  const lithuanian = await ask('GET', 'expenses/999999', { headers: { ...signedIn, 'Accept-Language': 'lt' } });
  expect(lithuanian.status).toBe(404);
  expect('text' in lithuanian && lithuanian.text).toMatch(/[ąčęėįšųūž]/); // letters arrive whole

  const { vendors, projects } = json<{ vendors: { id: number }[]; projects: { id: number }[] }>(await ask('GET', 'lookups/expense-form', { headers: signedIn }));
  const lunch = {
    vendorId: vendors[0]?.id, projectId: projects[0]?.id, expenseDate: ready.today, amount: 12.4, vatRate: 21, vatAmount: null,
    category: 'Meals', documentType: 'CashReceipt', description: 'Lunch', participants: null, receiptNumber: 'PHONE-1',
  };
  const saved = await ask('POST', 'expenses', send(lunch));
  expect(saved.status, 'text' in saved ? saved.text : '').toBe(201);

  const photo = { name: 'receipt.png', type: 'image/png', base64: PIXEL };
  const added = await ask('POST', `expenses/${json<{ id: number }>(saved).id}/receipts`, { headers: signedIn, form: [['file', photo], ['RecognitionStatus', 'NotProcessed']] });
  expect(added.status, 'text' in added ? added.text : '').toBe(201);
  const file = await ask('GET', `receipts/${json<{ id: number }>(added).id}/file`, { headers: signedIn });
  expect('base64' in file && file.base64).toBe(PIXEL); // the picture comes back as it went
});
