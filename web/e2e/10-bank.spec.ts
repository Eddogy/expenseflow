import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { people, shot, signedInPage } from './helpers.ts';

// Every way a payment can end, walked in a browser: through the page of the test bank and with a file for a real one.

test.use({ contextOptions: { reducedMotion: 'reduce' } }); // the stamp on the order fades in, and axe would call it too pale

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await signedInPage(browser, people.accountant);
});
test.afterAll(() => page.context().close());

const now = () => page.locator('.order-now').getByRole('heading');
const tick = (id: string) => page.getByLabel(`Select expense #${id}`, { exact: true });

/** Ticks the first expenses of the list and returns their numbers. */
async function choose(count: number): Promise<string[]> {
  await page.goto('/payments');
  const ticks = page.getByLabel(/^Select expense #/);
  await expect(ticks.nth(count - 1)).toBeVisible();
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    await ticks.nth(i).check();
    ids.push(/#(\d+)/.exec((await ticks.nth(i).getAttribute('aria-label')) ?? '')?.[1] ?? '');
  }
  return ids;
}

/** Sends the chosen expenses to the bank and stops on its page. */
async function goToBank(): Promise<void> {
  await page.getByRole('region', { name: 'Payment order' }).getByRole('button', { name: /^Pay €/ }).click();
  await expect(page.getByRole('heading', { name: 'Confirm the payment' })).toBeVisible();
}

/** Unfolds what a real bank does not have and picks how this one will answer. */
async function tellBank(ending: string): Promise<void> {
  await page.getByText('Try another ending').click();
  await page.getByLabel(ending).check();
}

async function expectAccessible(): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${page.url()}: ${v.id} – ${v.help} (${v.nodes[0]?.target.join(' ')})`)).toEqual([]);
}

test('the bank refuses one account: the rest is paid, the refused expense comes back with the reason', async () => {
  const [refused, paid] = await choose(2);
  await goToBank();
  await expectAccessible(); // the page of the bank
  await tellBank('Refuse the first one: wrong account');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(now()).toHaveText('The bank paid only a part');
  await expectAccessible();
  await shot(page, '60_bank_partly');
  await page.getByRole('link', { name: 'Back to payments' }).click();
  // Which of the two the bank refused depends on the order of the names, but exactly one is back
  await expect(page.getByLabel(/^Select expense #/).first()).toBeVisible();
  expect((await tick(refused ?? '').count()) + (await tick(paid ?? '').count())).toBe(1);
  await expect(page.getByText(/The bank does not know this account/).first()).toBeVisible();
});

test('there is no money in the account: nothing is paid and everything is back in the list', async () => {
  const ids = await choose(2);
  await goToBank();
  await tellBank('Refuse all: not enough money');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(now()).toHaveText('The bank refused the order');
  await page.getByRole('link', { name: 'Back to payments' }).click();
  for (const id of ids) await expect(tick(id)).toBeVisible();
});

test('cancelled in the bank: the order is cancelled here too', async () => {
  const [id = ''] = await choose(1);
  await goToBank();
  await page.getByRole('button', { name: 'Cancel the payment' }).click();

  await expect(now()).toHaveText('The order is cancelled');
  await page.getByRole('link', { name: 'Back to payments' }).click();
  await expect(tick(id)).toBeVisible();
});

test('the page of the bank was closed: the order waits in the list and can be continued or cancelled', async () => {
  const [id = ''] = await choose(1);
  await goToBank();
  await page.goto('/payments'); // left without an answer

  const open = page.getByRole('link', { name: /Confirm it in the bank/ }).first();
  await expect(open).toBeVisible();
  await expect(tick(id)).toHaveCount(0); // cannot be paid a second time meanwhile
  await open.click();
  await expect(now()).toHaveText('Confirm it in the bank');
  await expectAccessible();
  await page.getByRole('link', { name: 'Go to the bank' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm the payment' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Cancel the order' }).click();
  await expect(now()).toHaveText('The order is cancelled');
});

test('a slow bank: the page waits and shows the answer by itself', async () => {
  await choose(1);
  await goToBank();
  await tellBank('Take your time');
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(now()).toHaveText('The bank is paying');
  await expect(now()).toHaveText('The money is on its way', { timeout: 45_000 });
});

test('without a bank link: a SEPA file is downloaded and the order is marked as paid', async () => {
  const [id = ''] = await choose(1);
  await page.getByRole('region', { name: 'Payment order' }).getByRole('button', { name: 'File for the bank' }).click();
  await expect(now()).toHaveText('Give the file to your bank');
  await expectAccessible();

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the file' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^EF-\d{8}-[A-Z0-9]{6}\.xml$/);
  expect(readFileSync(await download.path(), 'utf8')).toContain('pain.001.001.09');

  await page.getByRole('button', { name: 'The bank has paid' }).click();
  await page.getByRole('button', { name: 'Yes, it is paid' }).click();
  await expect(now()).toHaveText('The money is on its way');
  await page.goto(`/expenses/${id}`);
  await expect(page.getByText('Paid').first()).toBeVisible();
});
