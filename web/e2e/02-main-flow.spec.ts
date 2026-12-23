import { expect, test } from '@playwright/test';
import { people, shot, shotOf, signedInPage, tinyJpeg, todayLt } from './helpers.ts';

// The whole way through four roles; each person has a separate browser context with its own cookies.

const jpeg = tinyJpeg('main flow');

test('an expense goes all the way: submitted → approved → paid → audit log', async ({ browser }) => {
  // 1. The employee submits an expense
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');
  await worker.getByRole('textbox', { name: /^Date/ }).fill(todayLt());
  // Fields with search: type a part of the name and choose from the list.
  await worker.getByRole('combobox', { name: 'Vendor' }).fill('Oktana');
  await worker.getByRole('option', { name: 'Oktana, UAB' }).click();
  await worker.getByRole('combobox', { name: 'Project' }).click();
  await worker.getByRole('option').nth(1).click(); // 0 is "– choose –"
  await worker.getByLabel('Category').selectOption({ label: 'Fuel' });
  await worker.getByLabel('Amount incl. VAT, €').fill('41.50');
  await worker.getByLabel('Document type').selectOption({ label: 'Till receipt' });
  await worker.getByLabel('Document no.').fill('E2E-0001');
  await worker.getByRole('textbox', { name: /^Description/ }).fill('Fuel for a trip to a client (browser test)');
  await shot(worker, '10_new_expense');
  await worker.getByRole('button', { name: 'Submit', exact: true }).click();

  await expect(worker).toHaveURL(/\/expenses\/\d+$/);
  const expenseId = /\/expenses\/(\d+)$/.exec(worker.url())?.[1] ?? '';
  expect(expenseId).not.toBe('');
  // The form also has a file field, and the address changes a moment before the page does
  await expect(worker.getByRole('heading', { name: `Expense #${expenseId}` })).toBeVisible();
  await worker.locator('input[type="file"]').setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(worker.getByRole('link', { name: 'receipt.jpg', exact: true })).toBeVisible();
  await shot(worker, '11_submitted_with_document');

  // 2. The manager approves it
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/approvals');
  await expect(manager.getByRole('link', { name: `Expense #${expenseId}` })).toBeVisible();
  // The list is long, so only the row of this expense is in the picture.
  await shotOf(manager.locator('tr', { has: manager.getByRole('link', { name: `Expense #${expenseId}` }) }), '12_waiting_for_approval');
  await manager.goto(`/approvals/${expenseId}`);
  await manager.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(manager.getByText('Approved').first()).toBeVisible();
  await shot(manager, '13_approved');

  // 3. The accountant marks it as paid
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/payments');
  // The field of the payment number is folded; the button in the row opens it.
  await accountant.getByRole('button', { name: `Enter no. for expense #${expenseId}`, exact: true }).click();
  await accountant.getByLabel(`Payment no. for expense #${expenseId}`).fill('PAV-E2E-0001');
  await shotOf(accountant.locator('tr', { has: accountant.getByLabel(`Payment no. for expense #${expenseId}`) }), '14_payment');
  // There are other expenses too, so the button is taken from the form of this row.
  await accountant.locator('form', { has: accountant.getByLabel(`Payment no. for expense #${expenseId}`) }).getByRole('button', { name: 'Mark as paid' }).click();
  await expect(accountant.getByLabel(`Payment no. for expense #${expenseId}`)).toHaveCount(0);

  // 4. The employee sees the final status
  await worker.reload();
  await expect(worker.getByText('Paid').first()).toBeVisible();
  await shot(worker, '15_paid');

  // 5. The administrator sees it in the audit log
  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/audit');
  await expect(admin.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  await expect(admin.getByText(`#${expenseId}`).first()).toBeVisible();
  await shot(admin, '16_audit_log');
});
