import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { shot } from '../helpers.ts';

// The demonstration: the real API and the real bank run inside this very page. One visitor plays everybody in turn,
// so the tests share one page and go in the order an expense travels.

test.describe.configure({ mode: 'serial' });

let page: Page;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
});
test.afterAll(() => page.context().close());

const strip = () => page.locator('.demo-bar');
const become = async (name: string) => {
  await strip().getByRole('button', { name: new RegExp(`^${name} `) }).click();
  await expect(page.getByRole('button', { name: new RegExp(`User menu: ${name}`) })).toBeVisible();
};
const bank = (): FrameLocator => page.frameLocator('.demo-bank iframe');

test('the visitor chooses a person while the server is still on its way', async () => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Who will you be today?' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  await page.getByRole('button', { name: /^Paulius/ }).click();
  await expect(page.getByRole('button', { name: /User menu: Paulius/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: /The company\s+owes you/ })).toBeVisible();
  await shot(page, '90_demo_home');
});

let expense = '';

test('a sample receipt fills in the form', async () => {
  await page.getByRole('link', { name: 'New expense' }).first().click();
  await page.getByRole('button', { name: 'Lunch receipt' }).click();
  await expect(page.getByText('meal.jpg')).toBeVisible();
  await expect(page.getByLabel('Amount incl. VAT, €')).toHaveValue('12.80');
  await shot(page, '91_demo_receipt');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page).toHaveURL(/\/expenseflow\/expenses\/\d+$/);
  expense = /(\d+)$/.exec(page.url())?.[1] ?? '';
  await expect(page.getByRole('heading', { name: `Expense #${expense}` })).toBeVisible();
  const photo = page.getByRole('img', { name: /meal/ }).first();
  await expect.poll(() => photo.evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth)).toBeGreaterThan(100); // the picture came from the server
});

test('the manager sees the same expense and approves it', async () => {
  await become('Eglė');
  await expect(page.getByRole('heading', { name: `Expense #${expense}` })).toBeVisible();
  await page.getByRole('link', { name: 'Approve or reject' }).click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByText(`Expense #${expense} approved.`)).toBeVisible();
});

test('the accountant pays in the bank, which opens in a window, and comes back', async () => {
  await become('Gabija');
  await page.getByRole('link', { name: 'Payments' }).first().click();
  await page.getByLabel(`Select expense #${expense}`, { exact: true }).check();
  await page.getByRole('button', { name: 'Pay €12.80' }).click();
  await expect(bank().getByRole('heading', { name: 'Confirm the payment' })).toBeVisible();
  await shot(page, '92_demo_bank');
  await bank().getByRole('button', { name: 'Confirm' }).click();
  await expect(page.locator('.demo-bank')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'The money is on its way' })).toBeVisible();
  await expect(page).toHaveURL(/\/expenseflow\/payments\/orders\/\d+/);
});

test('files download, only a PDF of a report is not possible here', async () => {
  await page.getByRole('link', { name: 'Monthly report' }).first().click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /CSV/ }).first().click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await page.getByRole('button', { name: /PDF/ }).first().click();
  await expect(page.getByText(/cannot draw a PDF/)).toBeVisible();
});

test('the server can be switched off, and the page says so', async () => {
  await strip().getByRole('button', { name: /^Demonstration/ }).click();
  await expect(page.getByText(/GET.*\/api\/v1\/.*200/).first()).toBeVisible();
  await page.getByLabel('The server is off').check();
  await shot(page, '93_demo_break');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'All expenses' }).first().click();
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await shot(page, '94_demo_off');
  await strip().getByRole('button', { name: /^Demonstration/ }).click();
  await page.getByLabel('Everything works').check();
  await page.keyboard.press('Escape');
  await page.getByRole('main').getByRole('button', { name: 'Try now' }).click();
  await expect(page.getByRole('table').or(page.locator('.table-cards')).first()).toBeVisible();
});

test('a document opens in a tab of its own, answered by the server of the first tab', async () => {
  await become('Paulius');
  await page.getByRole('link', { name: 'My expenses' }).first().click();
  await page.getByRole('link', { name: `Expense #${expense}` }).click();
  const address = await page.locator('a[href*="/api/v1/receipts/"]').first().getAttribute('href');
  const tab = await page.context().newPage();
  const answer = await tab.goto(address ?? '');
  expect(answer?.headers()['content-type']).toBe('image/jpeg');
  await tab.close();
});

test('a file of the site opens as a file for somebody who has been here before', async () => {
  const tab = await page.context().newPage();
  const answer = await tab.goto('./share.jpg'); // the film is opened the same way; it is added only when the site is published
  expect(answer?.headers()['content-type']).toBe('image/jpeg');
  await tab.close();
});

test('whoever the visitor becomes on the page of an expense, there is a page for them', async () => {
  for (const name of ['Eglė', 'Gabija', 'Tomas', 'Lukas', 'Paulius']) {
    await page.getByRole('link', { name: 'ExpenseFlow' }).first().click();
    await become('Paulius');
    await page.getByRole('link', { name: 'My expenses' }).first().click();
    await page.getByRole('link', { name: `Expense #${expense}` }).click();
    await become(name);
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Page not found');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});

test('after a reload everything begins from the start', async () => {
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Who will you be today?' })).toBeVisible();
});

test('an address that does not exist does not greet the accountant with "not found"', async () => {
  await page.goto('./nothing-here');
  await page.getByRole('button', { name: /^Gabija/ }).click();
  await expect(page.getByRole('button', { name: /User menu: Gabija/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Page not found');
  await expect(page).toHaveURL(/\/expenseflow\/$/);
});

test('nothing broke on the way', () => {
  expect(problems.filter((text) => !/503|Failed to load resource/.test(text))).toEqual([]);
});
