import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** Folder of the screenshots (can be changed with E2E_SHOTS). */
const SHOTS_DIR = process.env.E2E_SHOTS ?? join('test-results', 'shots');

/** Demo accounts from db/seed_data.json, one for each role. */
export const people = {
  employee: 'paulius.jankauskas@logitera.lt', // employee
  manager: 'egle.petrauskiene@logitera.lt', // manager, Paulius reports to her
  accountant: 'gabija.zukauskiene@logitera.lt', // accountant
  admin: 'lukas.butkus@logitera.lt', // administrator
} as const;

/** Signs in through the form. */
export async function login(page: Page, email: string, password = process.env.E2E_PASSWORD ?? ''): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** A separate browser context with its own cookies, so several roles can be signed in at once. */
export async function signedInPage(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email);
  await expect(page.getByRole('button', { name: /User menu/ })).toBeVisible();
  return page;
}

export async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOTS_DIR, `${name}.png`), fullPage: false });
}

/** Screenshot of one element. */
export async function shotOf(target: Locator, name: string): Promise<void> {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await target.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });
}

/** Today in Lithuania as yyyy-MM-dd (Swedish writes dates exactly so). */
export function todayLt(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vilnius' }).format(new Date());
}

/**
 * The smallest photo the server accepts: it checks the real structure of the file, not its name.
 * Give each expense its own content, because the same file twice counts as a duplicate receipt.
 */
export function tinyJpeg(content: string): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]), // start
    Buffer.from([0xff, 0xe0, 0x00, 0x07]), Buffer.from('JFIF\0', 'latin1'),
    Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0]), Buffer.from(content, 'latin1'), // picture data
    Buffer.from([0xff, 0xd9]), // end
  ]);
}
