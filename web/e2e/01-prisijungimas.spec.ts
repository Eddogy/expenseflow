import { expect, test } from '@playwright/test';
import { login, people, shot } from './helpers.ts';

test.describe('Prisijungimas', () => {
  test('neprisijungusį žmogų puslapis nuveda į prisijungimą', async ({ page }) => {
    await page.goto('/expenses');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Prisijungimas' })).toBeVisible();
    await shot(page, '01_prisijungimas');
  });

  test('neteisingas slaptažodis: aiški klaida ir žmogus lieka prisijungimo puslapyje', async ({ page }) => {
    await login(page, people.employee, 'Neteisingas1!');

    await expect(page.getByText('Nepavyko prisijungti')).toBeVisible();
    await expect(page.getByText('Neteisingas el. paštas arba slaptažodis.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await shot(page, '02_prisijungimas_klaida');
  });

  test('teisingi duomenys: darbuotojas patenka į pradžią ir gali atsijungti', async ({ page }) => {
    await login(page, people.employee);

    await expect(page).toHaveURL(/localhost:5173\/$/);
    await expect(page.getByRole('link', { name: 'Nauja išlaida' }).first()).toBeVisible();
    await shot(page, '03_pradzia_darbuotojas');

    await page.getByRole('button', { name: /Naudotojo meniu/ }).click();
    await page.getByRole('button', { name: 'Atsijungti' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
