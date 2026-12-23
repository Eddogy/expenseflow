import { expect, test } from '@playwright/test';
import { people, signedInPage, tinyJpeg, todayLt } from './helpers.ts';

// Nobody pays their own expense: the director approves and pays the accountant's one.
// The accountant cannot, and an ordinary manager does not see the payments page at all.
const TOMAS = 'tomas.kazlauskas@logitera.lt';
const jpeg = tinyJpeg('director pays');

test("the accountant's expense is paid by the director, not by the accountant", async ({ browser }) => {
  // 1. The accountant submits an expense with a document
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/expenses/new');
  await accountant.getByRole('textbox', { name: /^Date/ }).fill(todayLt());
  // Fields with search: type a part of the name and choose from the list.
  await accountant.getByRole('combobox', { name: 'Vendor' }).fill('Oktana');
  await accountant.getByRole('option', { name: 'Oktana, UAB' }).click();
  await accountant.getByRole('combobox', { name: 'Project' }).click();
  await accountant.getByRole('listbox').getByRole('option').nth(1).click(); // 0 is "– choose –"
  await accountant.getByLabel('Category').selectOption({ label: 'Fuel' });
  await accountant.getByLabel('Amount incl. VAT, €').fill('33.30');
  await accountant.getByLabel('Document no.').fill('E2E-DIR-0001');
  await accountant.getByRole('textbox', { name: /^Description/ }).fill('Fuel of the accountant (browser test)');
  await accountant.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(accountant).toHaveURL(/\/expenses\/\d+$/);
  const id = /\/expenses\/(\d+)$/.exec(accountant.url())?.[1] ?? '';
  // The form also has a file field, and the address changes a moment before the page does
  await expect(accountant.getByRole('heading', { name: `Expense #${id}` })).toBeVisible();
  await accountant.locator('input[type="file"]').setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(accountant.getByRole('link', { name: 'receipt.jpg', exact: true })).toBeVisible();

  // 2. The director, who is the accountant's manager, approves it
  const director = await signedInPage(browser, TOMAS);
  await director.goto(`/approvals/${id}`);
  await director.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(director.getByText(`Expense #${id} approved.`)).toBeVisible();

  // 3. The accountant cannot pay it
  await accountant.goto('/payments');
  await expect(accountant.locator('tr', { hasText: `#${id}` }).getByText('Your own expense')).toBeVisible();
  await expect(accountant.getByLabel(`Select expense #${id}`, { exact: true })).toHaveCount(0);

  // 4. The director pays: the rule "who approved does not pay" does not apply to the director
  await director.goto('/');
  await director.getByRole('link', { name: /Payments/ }).first().click();
  await director.getByLabel(`Select expense #${id}`, { exact: true }).check();
  await director.getByRole('button', { name: 'Paid another way? Enter the number' }).click(); // for example in cash
  await director.getByLabel(`Payment no. for expense #${id}`).fill('PAV-E2E-DIR-1');
  await director.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(director.getByLabel(`Payment no. for expense #${id}`)).toHaveCount(0);
  await accountant.goto(`/expenses/${id}`);
  await expect(accountant.getByText('Paid').first()).toBeVisible();

  // 5. An ordinary manager has no payments page
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/payments');
  await expect(manager.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
