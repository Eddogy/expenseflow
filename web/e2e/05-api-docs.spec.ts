import { expect, test } from '@playwright/test';
import { shot, shotOf } from './helpers.ts';

// The development certificate is signed by the computer itself, so HTTPS errors are ignored here.
test.use({ ignoreHTTPSErrors: true });

const API = 'https://localhost:7080';

test('Scalar shows the API description', async ({ page }) => {
  await page.goto(`${API}/scalar`);
  await expect(page.getByRole('heading', { name: /ExpenseFlow.API/i })).toBeVisible({ timeout: 20_000 });
  await shot(page, '40_scalar');
});

test('Swagger UI: sign-in with an empty field → 400, with a wrong password → 401', async ({ page }) => {
  await page.goto(`${API}/swagger`);
  const login = page.locator('#operations-Auth-post_api_v1_auth_login');
  await login.locator('.opblock-summary').click();
  await login.getByRole('button', { name: 'Try it out' }).click();
  const body = login.locator('textarea.body-param__text');
  const status = login.locator('.live-responses-table tbody .response-col_status').first();

  // 400: the email is empty
  await body.fill('{ "email": "", "password": "x" }');
  await login.getByRole('button', { name: 'Execute' }).click();
  await expect(status).toContainText('400', { timeout: 15_000 });
  await shotOf(login, '41_swagger_400');

  // 401: the format is right, the password is not
  await body.fill('{ "email": "paulius.jankauskas@logitera.lt", "password": "WrongPassword1!" }');
  await login.getByRole('button', { name: 'Execute' }).click();
  await expect(status).toContainText('401', { timeout: 15_000 });
  await shotOf(login, '42_swagger_401');
});
