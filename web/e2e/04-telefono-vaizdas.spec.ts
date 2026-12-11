import { expect, test } from '@playwright/test';
import { login, people, shot } from './helpers.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('telefone pradžia ir „Mano išlaidos“ telpa į ekraną be šoninio slinkimo', async ({ page }) => {
  await login(page, people.employee);
  await expect(page.getByRole('heading', { name: 'Pradžia' })).toBeVisible(); // telefone naudotojo meniu paslėptas
  await shot(page, '30_telefonas_pradzia');

  await page.goto('/expenses');
  await expect(page.getByRole('heading', { name: 'Mano išlaidos' })).toBeVisible();
  // Palaukiame, kol sąrašas įsikels.
  await expect(page.getByText('Įkeliama…')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Išlaida #\d+/ }).first()).toBeVisible();
  // Puslapis neturi būti platesnis už ekraną.
  // Kodas perduodamas tekstu, nes e2e failai tikrinami be DOM tipų.
  const overflow = Number(await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth'));
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, '31_telefonas_mano_islaidos');
});

test('telefone varpelio langelis atsidaro ir užsidaro palietus šalia', async ({ page }) => {
  // Langelis valdomas savo kodu, nes iOS 16 ir senesnėse HTML popover nėra.
  await login(page, people.employee);
  await expect(page.getByRole('heading', { name: 'Pradžia' })).toBeVisible();
  const panel = page.locator('.topbar .bell-panel');
  await expect(panel).toBeHidden();

  await page.locator('.topbar .bell-btn').tap();
  await expect(panel).toBeVisible();

  await page.locator('.app-footer').tap(); // palietimas už langelio ribų
  await expect(panel).toBeHidden();
});

test('telefone apmokėjimo forma telpa į ekraną be slinkimo į šoną', async ({ page }) => {
  // Telefone lentelė rodoma kortelėmis, todėl laukas ir mygtukas turi tilpti į ekraną.
  await login(page, people.accountant);
  await expect(page.getByRole('heading', { name: 'Pradžia' })).toBeVisible(); // palaukiame, kol prisijungimas pasibaigs
  await page.goto('/payments');
  await expect(page.getByRole('heading', { name: 'Apmokėjimai' })).toBeVisible();
  await page.getByRole('button', { name: /^Įrašyti mokėjimo Nr\. ranka/ }).first().click();
  const button = page.getByRole('button', { name: 'Pažymėti apmokėta' }).first();
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390); // ekrano plotis
});
