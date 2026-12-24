import { expect, test } from '@playwright/test';
import { login, people, shot } from './helpers.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('on a phone the home page and "My expenses" fit without scrolling sideways', async ({ page }) => {
  await login(page, people.employee);
  await expect(page.getByText(/^Hello, Paulius/)).toBeVisible(); // the user menu is hidden on a phone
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
  await expect(page.getByText(/^Hello, Paulius/)).toBeVisible();
  const panel = page.locator('.topbar .bell-panel');
  await expect(panel).toBeHidden();

  await page.locator('.topbar .bell-button').tap();
  await expect(panel).toBeVisible();

  await page.locator('.app-footer').tap(); // a tap outside the panel
  await expect(panel).toBeHidden();
});

test('on a phone the payment bar and the payment form fit without scrolling sideways', async ({ page }) => {
  await login(page, people.accountant);
  await expect(page.getByText(/^Hello, Gabija/)).toBeVisible(); // wait until the sign-in is over
  await page.goto('/payments');
  await expect(page.getByRole('heading', { name: 'Payments' })).toBeVisible();
  const fits = async (name: RegExp) => {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390); // width of the screen
  };

  // A ticked expense: the button is in the bar at the bottom
  const tick = page.getByLabel(/^Select expense #/).first();
  const id = /#(\d+)/.exec((await tick.getAttribute('aria-label')) ?? '')?.[1] ?? '';
  await tick.check();
  await fits(/^Pay €/);

  // A payment made another way is entered on the page of the expense
  await page.goto(`/expenses/${id}`);
  await page.getByRole('button', { name: 'Paid another way? Enter the number' }).click();
  await expect(page.getByLabel(`Payment no. for expense #${id}`)).toBeFocused();
  await fits(/^Mark as paid$/);
});
