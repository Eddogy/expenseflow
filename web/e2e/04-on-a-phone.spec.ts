import { expect, test } from '@playwright/test';
import { login, people, shot } from './helpers.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('on a phone the home page and "My expenses" fit without scrolling sideways', async ({ page }) => {
  await login(page, people.employee);
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible(); // the user menu is hidden on a phone
  await shot(page, '30_phone_home');

  await page.goto('/expenses');
  await expect(page.getByRole('heading', { name: 'My expenses' })).toBeVisible();
  // Wait for the list.
  await expect(page.getByText('Loading…')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Expense #\d+/ }).first()).toBeVisible();
  // The page must not be wider than the screen.
  // The code is a text because these files are checked without the browser types.
  const overflow = Number(await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth'));
  expect(overflow).toBeLessThanOrEqual(1);
  await shot(page, '31_phone_my_expenses');
});

test('on a phone the bell panel opens and closes with a tap outside', async ({ page }) => {
  // Our own code opens it, because iOS 16 and older have no HTML popover.
  await login(page, people.employee);
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
  const panel = page.locator('.topbar .bell-panel');
  await expect(panel).toBeHidden();

  await page.locator('.topbar .bell-button').tap();
  await expect(panel).toBeVisible();

  await page.locator('.app-footer').tap(); // a tap outside the panel
  await expect(panel).toBeHidden();
});

test('on a phone the payment form fits without scrolling sideways', async ({ page }) => {
  // On a phone the table turns into cards, so the field and the button have to fit.
  await login(page, people.accountant);
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible(); // wait until the sign-in is over
  await page.goto('/payments');
  await expect(page.getByRole('heading', { name: 'Payments' })).toBeVisible();
  await page.getByRole('button', { name: /^Enter no\./ }).first().click();
  const button = page.getByRole('button', { name: 'Mark as paid' }).first();
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390); // width of the screen
});
