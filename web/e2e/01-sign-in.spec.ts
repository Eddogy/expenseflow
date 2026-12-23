import { expect, test } from '@playwright/test';
import { login, people, shot } from './helpers.ts';

test.describe('Sign in', () => {
  test('someone who is not signed in is taken to the sign-in page', async ({ page }) => {
    await page.goto('/expenses');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in to ExpenseFlow' })).toBeVisible();
    await shot(page, '01_sign_in');
  });

  test('wrong password: a clear error, and the person stays on the page', async ({ page }) => {
    await login(page, people.employee, 'WrongPassword1!');

    await expect(page.getByText('Could not sign in')).toBeVisible();
    await expect(page.getByText('Wrong email or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await shot(page, '02_sign_in_error');
  });

  test('right details: the employee gets to the home page and can sign out', async ({ page }) => {
    await login(page, people.employee);

    await expect(page).toHaveURL(/localhost:5173\/$/);
    await expect(page.getByRole('link', { name: 'New expense' }).first()).toBeVisible();
    await shot(page, '03_home_employee');

    await page.getByRole('button', { name: /User menu/ }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
