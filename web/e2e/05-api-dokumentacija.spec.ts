import { expect, test } from '@playwright/test';
import { shot, shotOf } from './helpers.ts';

// Kūrimo sertifikatas pasirašytas paties kompiuterio, todėl HTTPS klaidos čia ignoruojamos.
test.use({ ignoreHTTPSErrors: true });

const API = 'https://localhost:7080';

test('Scalar parodo API aprašą', async ({ page }) => {
  await page.goto(`${API}/scalar`);
  await expect(page.getByRole('heading', { name: /ExpenseFlow.API/i })).toBeVisible({ timeout: 20_000 });
  await shot(page, '40_scalar');
});

test('Swagger UI: prisijungimas su tuščiu laukeliu → 400, su neteisingu slaptažodžiu → 401', async ({ page }) => {
  await page.goto(`${API}/swagger`);
  const login = page.locator('#operations-Auth-post_api_v1_auth_login');
  await login.locator('.opblock-summary').click();
  await login.getByRole('button', { name: 'Try it out' }).click();
  const body = login.locator('textarea.body-param__text');
  const status = login.locator('.live-responses-table tbody .response-col_status').first();

  // 400: neteisingas el. pašto formatas
  await body.fill('{ "email": "", "password": "x" }');
  await login.getByRole('button', { name: 'Execute' }).click();
  await expect(status).toContainText('400', { timeout: 15_000 });
  await shotOf(login, '41_swagger_400');

  // 401: tinkamas formatas, bet neteisingas slaptažodis
  await body.fill('{ "email": "paulius.jankauskas@expenseflow.lt", "password": "Neteisingas1!" }');
  await login.getByRole('button', { name: 'Execute' }).click();
  await expect(status).toContainText('401', { timeout: 15_000 });
  await shotOf(login, '42_swagger_401');
});
