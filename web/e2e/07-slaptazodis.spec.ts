import { expect, test } from '@playwright/test';
import { login, people, signedInPage } from './helpers.ts';

// A forgotten password: the administrator hands over a one-time link and never learns the new password.
const PERSON = 'dovydas.urbonas@logitera.lt';

test('pamirštas slaptažodis: administratorius duoda nuorodą, darbuotojas susikuria naują', async ({ browser }) => {
  const viaLink = `Aa1!${crypto.randomUUID()}`;
  const own = `Bb2!${crypto.randomUUID()}`;

  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/users');
  const row = admin.locator('tr', { hasText: PERSON });
  await row.getByRole('button', { name: 'Naujas slaptažodis' }).click();
  await admin.getByRole('button', { name: 'Sukurti nuorodą' }).click();
  const url = await admin.getByRole('textbox', { name: 'Nuoroda' }).inputValue();

  // The employee opens it in their own browser
  const employee = await (await browser.newContext()).newPage();
  await employee.goto(url);
  await employee.getByLabel('Naujas slaptažodis', { exact: true }).fill(viaLink);
  await employee.getByLabel('Pakartokite naują slaptažodį').fill(viaLink);
  await employee.getByRole('button', { name: 'Išsaugoti slaptažodį' }).click();
  await expect(employee.getByText('Slaptažodis pakeistas. Prisijunkite.')).toBeVisible();
  await login(employee, PERSON, viaLink);
  await expect(employee.getByRole('button', { name: /Naudotojo meniu/ })).toBeVisible();

  // The same link does not work twice
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await stranger.getByLabel('Naujas slaptažodis', { exact: true }).fill(own);
  await stranger.getByLabel('Pakartokite naują slaptažodį').fill(own);
  await stranger.getByRole('button', { name: 'Išsaugoti slaptažodį' }).click();
  await expect(stranger.getByText(/Nuoroda nebegalioja/)).toBeVisible();

  // Changing it yourself: a wrong current password is reported at its own field, then it works and you stay signed in
  await employee.goto('/password');
  await employee.getByLabel('Dabartinis slaptažodis').fill('Neteisingas1!');
  await employee.getByLabel('Naujas slaptažodis', { exact: true }).fill(own);
  await employee.getByLabel('Pakartokite naują slaptažodį').fill(own);
  await employee.getByRole('button', { name: 'Pakeisti slaptažodį' }).click();
  await expect(employee.getByText('Dabartinis slaptažodis neteisingas.')).toBeVisible();
  await employee.getByLabel('Dabartinis slaptažodis').fill(viaLink);
  await employee.getByRole('button', { name: 'Pakeisti slaptažodį' }).click();
  await expect(employee.getByText('Slaptažodis pakeistas.')).toBeVisible();
  await employee.reload();
  await expect(employee.getByRole('button', { name: /Naudotojo meniu/ })).toBeVisible();
});

test('vadovas, kuris yra ir buhalteris, mato abu meniu', async ({ browser }) => {
  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/users');
  const row = admin.locator('tr', { hasText: people.accountant });
  await row.getByText('Vadovas').first().click();
  await row.getByRole('button', { name: 'Išsaugoti' }).click();
  await expect(row.getByRole('button', { name: 'Išsaugoti' })).toHaveCount(0);

  const both = await signedInPage(browser, people.accountant);
  await expect(both.getByRole('link', { name: /Apmokėjimai/ }).first()).toBeVisible();
  await both.getByRole('link', { name: /Tvirtinimas/ }).first().click();
  await expect(both).toHaveURL(/\/approvals$/);
  await expect(both.getByRole('heading', { name: 'Prieiga draudžiama' })).toHaveCount(0);
});
