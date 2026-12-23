import { expect, test } from '@playwright/test';
import { people, shot, shotOf, signedInPage, tinyJpeg, todayLt } from './helpers.ts';
import { BANK } from './ports.ts';

// The whole way through four roles; each person has a separate browser context with its own cookies.

const jpeg = tinyJpeg('main flow');

test('an expense goes all the way: submitted → approved → paid → audit log', async ({ browser }) => {
  // 1. The employee submits an expense
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');
  await worker.locator('input[type="file"]').setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(worker.getByText('receipt.jpg')).toBeVisible();
  await worker.getByRole('textbox', { name: /^Date/ }).fill(todayLt());
  // Fields with search: type a part of the name and choose from the list.
  await worker.getByRole('combobox', { name: 'Vendor' }).fill('Oktana');
  await worker.getByRole('option', { name: 'Oktana, UAB' }).click();
  await worker.getByRole('combobox', { name: 'Project' }).click();
  await worker.getByRole('listbox').getByRole('option').nth(1).click(); // 0 is "– choose –"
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
  await expect(worker.getByRole('heading', { name: `Expense #${expenseId}` })).toBeVisible();
  await expect(worker.getByRole('link', { name: 'receipt.jpg', exact: true })).toBeVisible();
  await shot(worker, '11_submitted_with_document');

  // 2. The manager approves it
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/approvals');
  const waiting = manager.getByRole('list', { name: 'Expenses to approve' }).getByRole('link', { name: /Oktana, UAB.*€41\.50/ });
  await waiting.click();
  await expect(manager.getByRole('article', { name: `Expense #${expenseId}` })).toBeVisible(); // the expense opens next to the list
  await shot(manager, '12_waiting_for_approval');
  await manager.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(manager.getByText(`Expense #${expenseId} approved.`)).toBeVisible();
  // It leaves the list, and the next one is open
  await expect(waiting).toHaveCount(0);
  await expect(manager.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  await shot(manager, '13_approved');

  // 3. The accountant ticks it, confirms the order on the page of the bank and is sent back
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/payments');
  await accountant.getByLabel(`Select expense #${expenseId}`, { exact: true }).check();
  const order = accountant.getByRole('region', { name: 'Payment order' });
  await expect(order.getByText('Paulius Jankauskas')).toBeVisible();
  await shotOf(order, '14_payment');
  await order.getByRole('button', { name: 'Pay €41.50' }).click();
  await expect(accountant).toHaveURL(new RegExp(`^${BANK}/pay/`));
  await expect(accountant.getByText('€41.50').first()).toBeVisible();
  await shot(accountant, '14_bank');
  await accountant.getByRole('button', { name: 'Confirm' }).click();
  await expect(accountant.getByRole('heading', { name: 'The money is on its way' })).toBeVisible();
  await expect(accountant.getByText(/Payment no\. BNK-/)).toBeVisible();
  await shot(accountant, '14_paid_order');
  await accountant.getByRole('link', { name: 'Back to payments' }).click();
  await expect(accountant.getByRole('heading', { name: 'Payments' })).toBeVisible();
  await expect(accountant.getByLabel(`Select expense #${expenseId}`, { exact: true })).toHaveCount(0);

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
