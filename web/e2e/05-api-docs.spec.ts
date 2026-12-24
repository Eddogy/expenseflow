import { expect, test } from '@playwright/test';
import { shot } from './helpers.ts';
import { API } from './ports.ts';

// The development certificate is signed by the computer itself, so HTTPS errors are ignored here.
test.use({ ignoreHTTPSErrors: true });

test('Scalar shows the API description', async ({ page }) => {
  await page.goto(`${API}/scalar`);
  await expect(page.getByRole('heading', { name: /ExpenseFlow.API/i })).toBeVisible({ timeout: 20_000 });
  await shot(page, '40_scalar');
});

test('the start page of the server leads to the description', async ({ page }) => {
  await page.goto(API);
  await page.getByRole('link', { name: 'Description of the API' }).click();
  await expect(page).toHaveURL(/\/scalar\/?$/); // the page adds the slash itself
  await expect(page.getByRole('link', { name: 'ExpenseFlow API' })).toBeVisible();
});

test('sign-in without an e-mail → 400, with a wrong password → 401', async ({ request }) => {
  const signIn = (email: string, password: string) => request.post(`${API}/api/v1/auth/login`, { data: { email, password } });
  expect((await signIn('', 'x')).status()).toBe(400);
  expect((await signIn('paulius.jankauskas@logitera.lt', 'WrongPassword1!')).status()).toBe(401);
});
