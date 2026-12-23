import { expect, test } from '@playwright/test';
import { login, people } from './helpers.ts';

// A Lithuanian browser gets Lithuanian, and the person's own choice is remembered.
test.use({ locale: 'lt-LT' });

test('the page and the server speak the same language, and the choice is remembered', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Prisijungimas' })).toBeVisible();
  await page.getByLabel('El. paštas').fill(people.employee);
  await page.getByLabel('Slaptažodis', { exact: true }).fill('WrongPassword1!');
  await page.getByRole('button', { name: 'Prisijungti', exact: true }).click();
  await expect(page.getByText('Neteisingas el. paštas arba slaptažodis.')).toBeVisible(); // written by the server

  await page.getByRole('button', { name: 'English' }).click();
  await login(page, people.employee); // loads the page again and looks for the English labels
  await expect(page.getByRole('heading', { name: 'Hello, Paulius' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hello, Paulius' })).toBeVisible();
  expect(await page.evaluate('document.documentElement.lang')).toBe('en');
});
