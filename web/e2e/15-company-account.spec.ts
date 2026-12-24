import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { shot } from './helpers.ts';
import { ACCOUNTS } from './ports.ts';

// Signing in with the account the company already has: the browser goes to another website and comes back signed in.

test('the company account opens the page the person wanted', async ({ page }) => {
  await page.goto('/reports/monthly');
  await page.getByRole('link', { name: 'Sign in with Microsoft' }).click();

  await expect(page).toHaveURL(new RegExp(`^${ACCOUNTS}/connect/authorize`));
  await expect(page.getByRole('heading', { name: 'Who is signing in?' })).toBeVisible();
  await shot(page, '20_company_account');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await page.getByRole('button', { name: /Gabija Žukauskienė/ }).click();
  await expect(page).toHaveURL(/\/reports\/monthly$/);
  await expect(page.getByRole('button', { name: /User menu/ })).toBeVisible();
});

test('whoever is not on the list stays outside and reads why', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Sign in with Microsoft' }).click();
  await page.getByRole('button', { name: /Rūta Kitokia/ }).click();
  await expect(page.getByText('This company account is not on the list of employees. Ask your administrator to add you.')).toBeVisible();

  // The email of the director, but nobody has confirmed that it is his
  await page.getByRole('link', { name: 'Sign in with Microsoft' }).click();
  await page.getByRole('button', { name: /Tomas K\./ }).click();
  await expect(page.getByText('The email of this company account is not confirmed, so we cannot tell whose it is.')).toBeVisible();

  await page.getByRole('link', { name: 'Sign in with Microsoft' }).click();
  await page.getByRole('button', { name: 'Go back without signing in' }).click();
  await expect(page.getByText('You came back without signing in.')).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});
