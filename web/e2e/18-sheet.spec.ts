import { expect, test } from '@playwright/test';
import { people, signedInPage } from './helpers.ts';

test('an expense downloads as one PDF with its documents', async ({ browser }) => {
  const page = await signedInPage(browser, people.accountant);
  await page.goto('/all-expenses?status=Paid');
  await page.locator('main').getByRole('link', { name: /^#?\d+$|, UAB/ }).first().click();
  await expect(page).toHaveURL(/\/expenses\/\d+/);

  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download as PDF' }).click();
  const file = await waiting;

  expect(file.suggestedFilename()).toMatch(/^ExpenseFlow_\d+\.pdf$/);
  await expect(page.getByText('PDF file downloaded.')).toBeVisible();
  await page.context().close();
});
