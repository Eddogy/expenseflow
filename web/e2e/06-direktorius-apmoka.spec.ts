import { expect, test } from '@playwright/test';
import { people, signedInPage, todayLt } from './helpers.ts';

// R11 (keturių akių taisyklė): buhalterės išlaidą tvirtina ir apmoka direktorius.
// Pati buhalterė savo išlaidos apmokėti negali, o paprastas vadovas apmokėjimų puslapio nemato.
const TOMAS = 'tomas.kazlauskas@expenseflow.lt';
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x07, 0xff, 0xd9]); // kitoks turinys nei 02 teste: tas pats failas dviem išlaidoms atmetamas (R5a)

test('buhalterės išlaidą apmoka direktorius, o ne ji pati', async ({ browser }) => {
  // 1. Buhalterė pateikia išlaidą su dokumentu
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/expenses/new');
  await accountant.getByRole('textbox', { name: /^Data/ }).fill(todayLt());
  // Laukai su paieška: įrašome tekstą ir pasirenkame iš sąrašo.
  await accountant.getByRole('combobox', { name: 'Pardavėjas' }).fill('Circle K');
  await accountant.getByRole('option', { name: 'Circle K Kaunas Savanorių' }).click();
  await accountant.getByRole('combobox', { name: 'Projektas' }).click();
  await accountant.getByRole('option').nth(1).click(); // 0 – „– pasirinkite –“
  await accountant.getByLabel('Kategorija').selectOption({ label: 'Degalai' });
  await accountant.getByLabel('Suma su PVM, €').fill('33,30');
  await accountant.getByLabel('Dokumento Nr.').fill('E2E-DIR-0001');
  await accountant.getByLabel('Aprašymas').fill('Buhalterės degalai (naršyklės testas)');
  await accountant.getByRole('button', { name: 'Pateikti' }).click();
  await expect(accountant).toHaveURL(/\/expenses\/\d+$/);
  const id = /\/expenses\/(\d+)$/.exec(accountant.url())?.[1] ?? '';
  await accountant.getByLabel(/^Failas/).setInputFiles({ name: 'cekis.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(accountant.getByRole('link', { name: 'cekis.jpg' })).toBeVisible();

  // 2. Direktorius (buhalterės vadovas) patvirtina
  const director = await signedInPage(browser, TOMAS);
  await director.goto(`/approvals/${id}`);
  await director.getByRole('button', { name: 'Patvirtinti' }).click();
  await expect(director.getByText(`Išlaida #${id} patvirtinta.`)).toBeVisible();

  // 3. Buhalterė savo išlaidos apmokėti negali
  await accountant.goto('/payments');
  await expect(accountant.locator('tr', { hasText: `#${id}` }).getByText('Jūsų išlaida')).toBeVisible();
  await expect(accountant.getByRole('button', { name: `Įrašyti mokėjimo Nr. ranka išlaidai #${id}`, exact: true })).toHaveCount(0);

  // 4. Direktorius apmoka pats: jam taisyklė „tvirtinęs neapmoka“ netaikoma
  await director.goto('/');
  await director.getByRole('link', { name: /Apmokėjimai/ }).first().click();
  await director.getByRole('button', { name: `Įrašyti mokėjimo Nr. ranka išlaidai #${id}`, exact: true }).click();
  await director.getByLabel(`Mokėjimo Nr. išlaidai #${id}`).fill('PAV-E2E-DIR-1');
  await director.locator('form', { has: director.getByLabel(`Mokėjimo Nr. išlaidai #${id}`) }).getByRole('button', { name: 'Pažymėti apmokėta' }).click();
  await expect(director.getByLabel(`Mokėjimo Nr. išlaidai #${id}`)).toHaveCount(0);
  await accountant.goto(`/expenses/${id}`);
  await expect(accountant.getByText('Apmokėta').first()).toBeVisible();

  // 5. Paprastas vadovas apmokėjimų puslapio neturi
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/payments');
  await expect(manager.getByRole('heading', { name: 'Prieiga draudžiama' })).toBeVisible();
});
