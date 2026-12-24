import { expect, test } from '@playwright/test';
import { people, shot, signedInPage, todayLt } from './helpers.ts';

// A per diem: the person says where and when, the server works out the amount, the manager approves it without any document.

const daysAgo = (days: number) => new Date(Date.parse(todayLt()) - days * 86_400_000).toISOString().slice(0, 10);

test('a trip is worked out while the form is filled in, corrected and approved', async ({ browser }) => {
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');
  await worker.getByRole('link', { name: 'Per diem' }).click();

  // 1. Two full days and a late departure
  const country = worker.getByRole('combobox', { name: 'Country' });
  await country.click();
  await country.fill('Latvia');
  await worker.getByRole('option', { name: 'Latvia' }).click();
  await worker.getByLabel('Departure date').fill(daysAgo(4));
  await worker.getByLabel('Departure time').fill('2130');
  await worker.getByLabel('Return date').fill(daysAgo(2));
  await worker.getByLabel('Return time').fill('19');
  await worker.getByLabel('Purpose of the trip').click();
  await expect(worker.getByLabel('Departure time')).toHaveValue('21:30');
  await expect(worker.getByText('2 full days × €44.00')).toBeVisible();
  await expect(worker.getByText('€96.80')).toBeVisible();
  await shot(worker, '25_per_diem');

  // 2. Submitted, it has a number of its own and asks for no document
  await worker.getByRole('combobox', { name: 'Project' }).click();
  await worker.getByRole('listbox').getByRole('option').nth(1).click();
  await worker.getByLabel('Purpose of the trip').fill('Handing over the terminals in Riga');
  await worker.getByRole('button', { name: 'Submit' }).click();
  await expect(worker).toHaveURL(/\/expenses\/\d+$/);
  await expect(worker.getByText('3 days, Latvia')).toBeVisible();
  const id = worker.url().split('/').pop() ?? '';

  // 3. The same days cannot be paid twice
  await worker.goto('/expenses/new/trip');
  await country.click();
  await country.fill('Estonia');
  await worker.getByRole('option', { name: 'Estonia' }).click();
  await worker.getByLabel('Departure date').fill(daysAgo(2));
  await worker.getByLabel('Departure time').fill('20:00');
  await worker.getByLabel('Return date').fill(daysAgo(1));
  await worker.getByLabel('Return time').fill('18:00');
  await worker.getByRole('combobox', { name: 'Project' }).click();
  await worker.getByRole('listbox').getByRole('option').nth(1).click();
  await worker.getByLabel('Purpose of the trip').fill('A second trip on the same day');
  await worker.getByRole('button', { name: 'Submit' }).click();
  await expect(worker.getByText(`Some of these days are already in another trip (no. ${id}).`)).toBeVisible();

  // 4. Corrected: the departure was in the morning, so all three days are full
  await worker.goto(`/expenses/${id}/edit`);
  await worker.getByLabel('Departure time').fill('8');
  await expect(worker.getByText('3 full days × €44.00')).toBeVisible();
  await worker.getByRole('button', { name: 'Save' }).click();
  await expect(worker.getByText('€132.00').first()).toBeVisible();

  // 5. The manager sees the same calculation and can approve it
  const manager = await signedInPage(browser, people.manager);
  await manager.goto(`/approvals/${id}`);
  await expect(manager.getByText('3 full days × €44.00')).toBeVisible();
  await shot(manager, '26_per_diem_to_approve');
  await manager.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(manager.getByText(`Expense #${id} approved.`)).toBeVisible();
});

test('impossible times are explained next to the fields', async ({ browser }) => {
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new/trip');
  await worker.getByLabel('Departure time').fill('25:00');
  await worker.getByRole('button', { name: 'Submit' }).click();
  await expect(worker.getByText('Choose a country.')).toBeVisible();
  await expect(worker.getByText('Enter a time, e.g. 08:30.')).toHaveCount(2);
});
