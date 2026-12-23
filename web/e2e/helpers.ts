import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** Ekrano nuotraukų aplankas (galima keisti kintamuoju E2E_SHOTS). */
const SHOTS_DIR = process.env.E2E_SHOTS ?? join('test-results', 'shots');

/** Testinės paskyros iš db/seed_data.json, po vieną kiekvienam vaidmeniui. */
export const people = {
  employee: 'paulius.jankauskas@logitera.lt', // D1 darbuotojas
  manager: 'egle.petrauskiene@logitera.lt', // V1 vadovė (Paulius – jos pavaldinys)
  accountant: 'gabija.zukauskiene@logitera.lt', // B1 buhalterė
  admin: 'lukas.butkus@logitera.lt', // A1 administratorius
} as const;

/** Prisijungia per prisijungimo formą. */
export async function login(page: Page, email: string, password = process.env.E2E_PASSWORD ?? ''): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('El. paštas').fill(email);
  await page.getByLabel('Slaptažodis').fill(password);
  await page.getByRole('button', { name: 'Prisijungti' }).click();
}

/** Atskiras naršyklės kontekstas su savo slapukais, kad vienu metu būtų prisijungę keli vaidmenys. */
export async function signedInPage(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email);
  await expect(page.getByRole('button', { name: /Naudotojo meniu/ })).toBeVisible();
  return page;
}

export async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOTS_DIR, `${name}.png`), fullPage: false });
}

/** Tik vieno elemento ekrano nuotrauka. */
export async function shotOf(target: Locator, name: string): Promise<void> {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await target.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });
}

/** Šiandienos data yyyy-MM-dd Lietuvos laiku (sv-SE formatas būtent toks). */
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
