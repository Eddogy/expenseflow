import { expect, test } from '@playwright/test';
import { people, signedInPage, todayLt } from './helpers.ts';

// Two people at the same time: what one does, the other sees without refreshing the page.

test('an expense arrives on the desk of the manager, and a change under their hands is not approved by mistake', async ({ browser }) => {
  const manager = await signedInPage(browser, people.manager);
  const employee = await signedInPage(browser, people.employee);
  await manager.goto('/approvals');
  const pile = manager.getByRole('list', { name: 'Expenses to approve' });
  await expect(pile).toBeVisible();
  const reading = await manager.locator('.queue-item.is-active').innerText();
  await expect(pile.getByText('€41.37')).toHaveCount(0);

  await employee.goto('/expenses/new');
  await employee.getByRole('textbox', { name: /^Date/ }).fill(todayLt());
  await employee.getByRole('combobox', { name: 'Vendor' }).fill('Telvika');
  await employee.getByRole('option', { name: 'Telvika, UAB' }).click();
  await employee.getByRole('combobox', { name: 'Project' }).click();
  await employee.getByRole('listbox').getByRole('option').nth(1).click();
  await employee.getByLabel('Category').selectOption('Communications');
  await employee.getByLabel('Amount incl. VAT, €').fill('41.37');
  await employee.getByLabel('Document type').selectOption({ label: 'VAT invoice' });
  await employee.getByLabel('Document no.').fill('LIVE-0001');
  await employee.getByRole('textbox', { name: /^Description/ }).fill('A phone line for the warehouse');
  await employee.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(employee).toHaveURL(/\/expenses\/\d+/);

  // Nobody has touched the page of the manager: the expense is there, and the one being read has not moved
  const arrived = pile.getByRole('listitem').filter({ hasText: '€41.37' });
  await expect(arrived).toBeVisible({ timeout: 5000 });
  expect(await manager.locator('.queue-item.is-active').innerText()).toBe(reading);

  await arrived.getByRole('link').click();
  await expect(manager.getByRole('article', { name: /Expense #/ })).toContainText('€41.37');

  await employee.goto(`${employee.url().replace(/[?#].*$/, '')}/edit`);
  await employee.getByLabel('Amount incl. VAT, €').fill('91.37');
  await employee.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(manager.getByText('This expense has just been changed.')).toBeVisible({ timeout: 5000 });
  await expect(manager.getByRole('article', { name: /Expense #/ })).toContainText('€41.37'); // still what they have read
  await manager.getByRole('button', { name: 'Show the new one' }).click();
  await expect(manager.getByRole('article', { name: /Expense #/ })).toContainText('€91.37');

  await manager.context().close();
  await employee.context().close();
});
