import { expect, test } from '@playwright/test';
import { people, shot, signedInPage } from './helpers.ts';

// The form says what happens to the VAT while the person can still ask the seller for another document.
// The three companies that are not vendors yet are in the demo data ("registry"), so no real register is asked.

test('a shop that is not in the list is added by its VAT number, and the form says that the VAT is lost', async ({ browser }) => {
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');

  // 1. Nothing is found, so the list itself offers to add the shop
  const vendor = worker.getByRole('combobox', { name: 'Vendor' });
  await vendor.click();
  await vendor.fill('lt 100091284714');
  await worker.getByRole('option', { name: 'Not in the list – add by VAT number' }).click();
  await worker.getByRole('button', { name: 'Find' }).click();
  await expect(worker.getByText('Kepinių uostas, UAB')).toBeVisible();
  await shot(worker, '22_new_vendor');
  await worker.getByRole('button', { name: 'Add and choose' }).click();
  await expect(vendor).toHaveValue('Kepinių uostas, UAB');

  // 2. A till receipt loses the VAT, an invoice brings it back
  await worker.getByLabel('Category').selectOption('Meals');
  await worker.getByLabel('Amount incl. VAT').fill('24.20');
  await expect(worker.getByText('€4.20 of VAT will not come back')).toBeVisible();
  await expect(worker.getByText('LT100058225816')).toBeVisible(); // our own details for the seller
  await shot(worker, '23_vat_lost');
  await worker.getByLabel('Document type').selectOption('VatInvoice');
  await expect(worker.getByText('The company gets back €4.20 of VAT.')).toBeVisible();

  // 3. The expense from the new shop can be submitted at once
  await worker.getByLabel('Document no.').fill('KU-2210');
  await worker.getByRole('combobox', { name: 'Project' }).click();
  await worker.getByRole('listbox').getByRole('option').nth(1).click();
  await worker.getByLabel('Description').fill('Cakes for the meeting with the port');
  await worker.getByRole('button', { name: 'Submit' }).click();
  await expect(worker).toHaveURL(/\/expenses\/\d+$/);
  await expect(worker.getByText('Kepinių uostas, UAB').filter({ visible: true }).first()).toBeVisible();
});

test('a wrong VAT number is explained, and Enter does not submit the expense', async ({ browser }) => {
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');
  await worker.getByRole('button', { name: 'Not in the list? Add the seller by its VAT number' }).click();
  await worker.getByLabel("Seller's VAT number").fill('LT123');
  await worker.keyboard.press('Enter');
  await expect(worker.getByText('Lithuanian VAT number: LT and 9 or 12 digits.')).toBeVisible();
  await expect(worker.getByText('Choose a vendor.')).toHaveCount(0);
});

test('the accountant sees the lost VAT of a month and checks a vendor', async ({ browser }) => {
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/reports/monthly');
  // The newest month may have no such expense yet, so the last full month is opened
  const past = new Date();
  past.setMonth(past.getMonth() - 1, 1);
  await accountant.goto(`/reports/monthly?year=${past.getFullYear()}&month=${past.getMonth() + 1}`);
  const lost = accountant.getByRole('region', { name: 'VAT that did not come back' });
  await expect(lost.getByRole('cell', { name: 'No VAT invoice' }).first()).toBeVisible();
  await expect(accountant.getByRole('region', { name: 'Totals of the month' }).getByText('Lost VAT')).toBeVisible();
  await lost.scrollIntoViewIfNeeded();
  await shot(accountant, '24_lost_vat');

  await accountant.goto('/vendors/3');
  await accountant.getByRole('button', { name: 'Check now' }).click();
  await expect(accountant.getByText('The vendor is a VAT payer.')).toBeVisible();

  // A new vendor is filled in from the register
  await accountant.goto('/vendors/new');
  await accountant.getByLabel('VAT number').fill('LT100093465215');
  await accountant.getByRole('button', { name: 'Fill in from the register' }).click();
  await expect(accountant.getByLabel('Name')).toHaveValue('Raidžių dirbtuvė, MB');
  await expect(accountant.getByLabel('City')).toHaveValue('Šiauliai');
});
