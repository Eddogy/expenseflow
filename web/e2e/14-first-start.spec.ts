import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { login, shot } from './helpers.ts';
import { EMPTY_API, EMPTY_WEB, EMPTY_WEB_PORT, VITE_CACHE } from './ports.ts';
import { apiIsHealthy, killTree, siteIsHealthy, start, startProject, waitUntil } from './servers.ts';

// A company starts with an empty system: a code from the server, the company, its people from Excel, and the first of them signs in.

test.use({ baseURL: EMPTY_WEB, contextOptions: { reducedMotion: 'reduce' } });

const servers: ChildProcess[] = [];
const receipts = mkdtempSync(join(tmpdir(), 'expenseflow-e2e-'));
let printed = ''; // what the server wrote, because the setup code is there and nowhere else

test.beforeAll(async () => {
  test.setTimeout(150_000); // the new database gets all migrations
  servers.push(
    startProject(
      'ExpenseFlow.Api',
      {
        ASPNETCORE_ENVIRONMENT: 'Development',
        ASPNETCORE_URLS: EMPTY_API,
        ConnectionStrings__DefaultConnection: `${process.env.E2E_SQL_SERVER};Database=ExpenseFlowEmpty`,
        Seed__Enabled: 'false',
        Storage__ReceiptsPath: receipts,
        RateLimiting__LoginPermitLimit: '1000',
        VatRegistry__Url: '', // no internet: the name of the company is typed by hand
        // Development has the company of the demo, and here there is none yet
        ...Object.fromEntries(['Name', 'Code', 'VatCode', 'Address', 'Iban', 'Bic', 'EmailDomain'].map((field) => [`Company__${field}`, ''])),
      },
      { onText: (text) => (printed += text), alreadyRunning: true },
    ),
    start(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(EMPTY_WEB_PORT), '--strictPort'], { API_URL: EMPTY_API, VITE_CACHE: `${VITE_CACHE}-empty` }),
  );
  await waitUntil('the empty system is ready', () => apiIsHealthy(EMPTY_API), 140);
  await waitUntil('its website is ready', () => siteIsHealthy(EMPTY_WEB), 30);
});

test.afterAll(() => {
  for (const server of servers) killTree(server);
  rmSync(receipts, { recursive: true, force: true });
});

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
}

test('from an empty system to the first invited person', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const secret = `Aa1!${crypto.randomUUID()}`;

  // 1. Whoever finds the address first cannot take the system over: the code is only in the window of the server
  await page.goto('/');
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByLabel('Setup code').fill('AAAA-AAAA');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/The setup code is wrong/)).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Setup code').fill(/Setup code: ([A-Z0-9-]{9})/.exec(printed)?.[1] ?? '');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 2. The company and the first administrator
  await page.getByLabel('Name of the company').fill('Kelmo baldai, UAB');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('First name').fill('Rasa');
  await page.getByLabel('Last name').fill('Rasaitė');
  await page.getByLabel('Position').fill('Director');
  await page.getByLabel('Work email').fill('rasa@kelmobaldai.lt');
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'Almost ready to work' })).toBeVisible();
  await shot(page, '30_first_start');

  // 3. The account from which the money is paid
  await page.getByRole('link', { name: 'Add the account' }).click();
  await page.getByLabel('Bank account (IBAN)').fill('LT12 1000 0111 0100 1000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();

  // 4. People from Excel: one mistake stops everybody, then all are added at once
  const list = ['Vardas\tPavardė\tEl. paštas\tPareigos\tSkyrius\tVadovas', 'Ona\tOnaitė\tona@kelmobaldai\tSiuvėja\tCechas\tJonas Jonaitis', 'Jonas\tJonaitis\tjonas@kelmobaldai.lt\tCecho vadovas\tCechas\tRasa Rasaitė', 'Greta\tGretaitė\tgreta@kelmobaldai.lt\tBuhalterė\tAdministracija\t'].join('\n');
  await page.goto('/employees/import');
  await page.getByLabel('List of people').fill(list);
  await page.getByRole('button', { name: 'Check the list' }).click();
  await expect(page.getByRole('heading', { name: 'Lines to correct: 1 of 3' })).toBeVisible();
  await expect(page.getByText('This email address is not valid.')).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('List of people').fill(list.replace('ona@kelmobaldai\t', 'ona@kelmobaldai.lt\t'));
  await page.getByRole('button', { name: 'Check the list' }).click();
  await page.getByRole('button', { name: 'Add 3 people' }).click();

  // 5. Each gets a link; the letter is written by the mail program of the administrator
  await expect(page.getByRole('heading', { name: '3 people have not joined yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Create the links' }).click();
  const letter = await page.getByRole('link', { name: 'Write a letter to Jonas Jonaitis' }).getAttribute('href');
  const link = /http\S+/.exec(decodeURIComponent(letter ?? ''))?.[0] ?? '';
  await expectAccessible(page);
  await shot(page, '31_invitations');

  // 6. The invited manager creates a password and works at once: the list said that Ona is in their team
  const invited = await (await browser.newContext()).newPage();
  await invited.goto(link);
  await expect(invited.getByRole('heading', { name: 'Welcome' })).toBeVisible();
  await expectAccessible(invited);
  await invited.getByLabel('New password', { exact: true }).fill(secret);
  await invited.getByLabel('Repeat the new password').fill(secret);
  await invited.getByRole('button', { name: 'Create the password' }).click();
  await expect(invited.getByText('The password is saved. Sign in with your work email.')).toBeVisible();
  await login(invited, 'jonas@kelmobaldai.lt', secret);
  await expect(invited.getByRole('link', { name: /^Approvals/ })).toBeVisible();

  // 7. The same link does not open the account to somebody else
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await stranger.getByLabel('New password', { exact: true }).fill(`${secret}2`);
  await stranger.getByLabel('Repeat the new password').fill(`${secret}2`);
  await stranger.getByRole('button', { name: 'Create the password' }).click();
  await expect(stranger.getByText(/The link has expired/)).toBeVisible();

  // 8. With an accountant the list of first steps disappears, and nobody can start the setup again
  await page.goto('/employees');
  await page.getByRole('row', { name: /greta@kelmobaldai\.lt/ }).getByRole('link').click();
  await page.getByRole('checkbox', { name: /Accountant/ }).check();
  await page.getByRole('button', { name: 'Save the rights' }).click();
  await expect(page.getByText(/^Rights saved/)).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '2 people have not joined yet' })).toBeVisible();
  await stranger.goto('/setup');
  await expect(stranger).toHaveURL(/\/login/);
});
