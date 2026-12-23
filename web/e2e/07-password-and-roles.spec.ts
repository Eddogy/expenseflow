import { expect, test } from '@playwright/test';
import { login, people, signedInPage } from './helpers.ts';

// A forgotten password: the administrator hands over a one-time link and never learns the new password.
const PERSON = 'dovydas.urbonas@logitera.lt';

test('a forgotten password: the administrator gives a link, the employee sets a new one', async ({ browser }) => {
  const viaLink = `Aa1!${crypto.randomUUID()}`;
  const own = `Bb2!${crypto.randomUUID()}`;

  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/users');
  const row = admin.locator('tr', { hasText: PERSON });
  await row.getByRole('button', { name: 'New password' }).click();
  await admin.getByRole('button', { name: 'Create the link' }).click();
  const link = admin.getByRole('textbox', { name: 'Link' });
  await expect(link).toHaveValue(/#user=/); // the window opens a moment before the link is in the field
  const url = await link.inputValue();

  // The employee opens it in their own browser
  const employee = await (await browser.newContext()).newPage();
  await employee.goto(url);
  await employee.getByLabel('New password', { exact: true }).fill(viaLink);
  await employee.getByLabel('Repeat the new password').fill(viaLink);
  await employee.getByRole('button', { name: 'Save the password' }).click();
  await expect(employee.getByText('Password changed. Sign in.')).toBeVisible();
  await login(employee, PERSON, viaLink);
  await expect(employee.getByRole('button', { name: /User menu/ })).toBeVisible();

  // The same link does not work twice
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await stranger.getByLabel('New password', { exact: true }).fill(own);
  await stranger.getByLabel('Repeat the new password').fill(own);
  await stranger.getByRole('button', { name: 'Save the password' }).click();
  await expect(stranger.getByText(/The link has expired/)).toBeVisible();

  // Changing it yourself: a wrong current password is reported at its own field, then it works and you stay signed in
  await employee.goto('/password');
  await employee.getByLabel('Current password').fill('WrongPassword1!');
  await employee.getByLabel('New password', { exact: true }).fill(own);
  await employee.getByLabel('Repeat the new password').fill(own);
  await employee.getByRole('button', { name: 'Change the password' }).click();
  await expect(employee.getByText('The current password is wrong.')).toBeVisible();
  await employee.getByLabel('Current password').fill(viaLink);
  await employee.getByRole('button', { name: 'Change the password' }).click();
  await expect(employee.getByText('Password changed.')).toBeVisible();
  await employee.reload();
  await expect(employee.getByRole('button', { name: /User menu/ })).toBeVisible();
});

test('an accountant who is also a manager sees both menus', async ({ browser }) => {
  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/users');
  const row = admin.locator('tr', { hasText: people.accountant });
  await row.getByText('Manager').first().click();
  await row.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

  const both = await signedInPage(browser, people.accountant);
  await expect(both.getByRole('link', { name: /Payments/ }).first()).toBeVisible();
  await both.getByRole('link', { name: /Approvals/ }).first().click();
  await expect(both).toHaveURL(/\/approvals$/);
  await expect(both.getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
});
