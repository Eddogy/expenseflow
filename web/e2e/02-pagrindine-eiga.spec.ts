import { expect, test } from '@playwright/test';
import { people, shot, shotOf, signedInPage, todayLt } from './helpers.ts';

// Visa eiga per keturis vaidmenis; kiekvienas naudotojas turi atskirą naršyklės kontekstą su savo slapukais.

// Mažiausias JPEG: serveris failo tipą tikrina pagal turinį, ne pagal plėtinį (R9).
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);

test('išlaida nueina visą kelią: pateikta → patvirtinta → apmokėta → auditas', async ({ browser }) => {
  // 1. Darbuotojas pateikia išlaidą
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/new');
  await worker.getByRole('textbox', { name: /^Data/ }).fill(todayLt());
  // Laukai su paieška: įrašome tekstą ir pasirenkame iš sąrašo.
  await worker.getByRole('combobox', { name: 'Pardavėjas' }).fill('Circle K');
  await worker.getByRole('option', { name: 'Circle K Kaunas Savanorių' }).click();
  await worker.getByRole('combobox', { name: 'Projektas' }).click();
  await worker.getByRole('option').nth(1).click(); // 0 – „– pasirinkite –“
  await worker.getByLabel('Kategorija').selectOption({ label: 'Degalai' });
  await worker.getByLabel('Suma su PVM, €').fill('41,50');
  await worker.getByLabel('Dokumento tipas').selectOption({ label: 'Kasos kvitas' });
  await worker.getByLabel('Dokumento Nr.').fill('E2E-0001');
  await worker.getByLabel('Aprašymas').fill('Degalai kelionei pas klientą (naršyklės testas)');
  await shot(worker, '10_nauja_islaida_forma');
  await worker.getByRole('button', { name: 'Pateikti' }).click();

  await expect(worker).toHaveURL(/\/expenses\/\d+$/);
  const expenseId = /\/expenses\/(\d+)$/.exec(worker.url())?.[1] ?? '';
  expect(expenseId).not.toBe('');
  await worker.getByLabel(/^Failas/).setInputFiles({ name: 'cekis.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await expect(worker.getByRole('link', { name: 'cekis.jpg' })).toBeVisible();
  await shot(worker, '11_islaida_pateikta_su_dokumentu');

  // 2. Vadovė patvirtina
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/approvals');
  await expect(manager.getByRole('link', { name: `Išlaida #${expenseId}` })).toBeVisible();
  // Eilė ilga, todėl fotografuojama tik šios išlaidos eilutė.
  await shotOf(manager.locator('tr', { has: manager.getByRole('link', { name: `Išlaida #${expenseId}` }) }), '12_tvirtinimo_eile');
  await manager.goto(`/approvals/${expenseId}`);
  await manager.getByRole('button', { name: 'Patvirtinti' }).click();
  await expect(manager.getByText('Patvirtinta').first()).toBeVisible();
  await shot(manager, '13_islaida_patvirtinta');

  // 3. Buhalterė pažymi apmokėta
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/payments');
  // Mokėjimo Nr. laukas suskleistas, jį atveria eilutės mygtukas.
  await accountant.getByRole('button', { name: `Įrašyti mokėjimo Nr. ranka išlaidai #${expenseId}`, exact: true }).click();
  await accountant.getByLabel(`Mokėjimo Nr. išlaidai #${expenseId}`).fill('PAV-E2E-0001');
  await shotOf(accountant.locator('tr', { has: accountant.getByLabel(`Mokėjimo Nr. išlaidai #${expenseId}`) }), '14_apmokejimas');
  // Eilėje yra ir kitų išlaidų, todėl mygtukas imamas iš tos pačios eilutės formos.
  await accountant.locator('form', { has: accountant.getByLabel(`Mokėjimo Nr. išlaidai #${expenseId}`) }).getByRole('button', { name: 'Pažymėti apmokėta' }).click();
  await expect(accountant.getByLabel(`Mokėjimo Nr. išlaidai #${expenseId}`)).toHaveCount(0);

  // 4. Darbuotojas mato galutinę būseną
  await worker.reload();
  await expect(worker.getByText('Apmokėta').first()).toBeVisible();
  await shot(worker, '15_islaida_apmoketa');

  // 5. Administratorius mato įrašą audito žurnale
  const admin = await signedInPage(browser, people.admin);
  await admin.goto('/admin/audit');
  await expect(admin.getByRole('heading', { name: 'Audito žurnalas' })).toBeVisible();
  await expect(admin.getByText(`#${expenseId}`).first()).toBeVisible();
  await shot(admin, '16_audito_zurnalas');
});
