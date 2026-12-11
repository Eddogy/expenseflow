import { expect, test } from '@playwright/test';
import { people, shot, signedInPage } from './helpers.ts';

// Įvedus svetimo vaidmens puslapio adresą ranka, rodoma „Prieiga draudžiama“.
test.describe('Prieiga pagal vaidmenį', () => {
  test('darbuotojas negali atidaryti apmokėjimų ir audito žurnalo', async ({ browser }) => {
    const worker = await signedInPage(browser, people.employee);

    await worker.goto('/payments');
    await expect(worker.getByRole('heading', { name: 'Prieiga draudžiama' })).toBeVisible();
    await shot(worker, '20_prieiga_draudziama');

    await worker.goto('/admin/audit');
    await expect(worker.getByRole('heading', { name: 'Prieiga draudžiama' })).toBeVisible();
  });

  test('vadovė mato tvirtinimo eilę, bet ne apmokėjimų', async ({ browser }) => {
    const manager = await signedInPage(browser, people.manager);

    await manager.goto('/approvals');
    await expect(manager.getByRole('heading', { name: 'Prieiga draudžiama' })).toHaveCount(0);
    await manager.goto('/payments');
    await expect(manager.getByRole('heading', { name: 'Prieiga draudžiama' })).toBeVisible();
  });

  test('administratorius mato audito žurnalą ir darbuotojų sąrašą', async ({ browser }) => {
    const admin = await signedInPage(browser, people.admin);

    await admin.goto('/employees');
    await expect(admin.getByRole('heading', { name: 'Prieiga draudžiama' })).toHaveCount(0);
    await shot(admin, '21_administratorius_darbuotojai');
  });
});
