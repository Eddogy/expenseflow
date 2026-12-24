import { expect, test } from '@playwright/test';
import { people, shot, signedInPage } from './helpers.ts';

// Typing the address of a page of another role shows "Access denied".
test.describe('Access by role', () => {
  test('an employee cannot open payments or the audit log', async ({ browser }) => {
    const worker = await signedInPage(browser, people.employee);

    await worker.goto('/payments');
    await expect(worker.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    await shot(worker, '20_access_denied');

    await worker.goto('/admin/audit');
    await expect(worker.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });

  test('a manager sees the approvals, but not the payments', async ({ browser }) => {
    const manager = await signedInPage(browser, people.manager);

    await manager.goto('/approvals');
    await expect(manager.getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
    await manager.goto('/payments');
    await expect(manager.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });

  // Whoever gives out the rights does not see the money, and whoever pays does not see who watches over it
  test('an administrator has no way to the money, an accountant none to the audit log', async ({ browser }) => {
    const admin = await signedInPage(browser, people.admin);
    for (const path of ['/all-expenses', '/vendors', '/projects', '/payments']) {
      await admin.goto(path);
      await expect(admin.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    }

    const accountant = await signedInPage(browser, people.accountant);
    for (const path of ['/admin/audit', '/employees', '/employees/import', '/employees/invitations', '/company']) {
      await accountant.goto(path);
      await expect(accountant.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    }
  });

  test('an administrator sees the list of people', async ({ browser }) => {
    const admin = await signedInPage(browser, people.admin);

    await admin.goto('/employees');
    await expect(admin.getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
    await shot(admin, '21_admin_employees');
  });
});
