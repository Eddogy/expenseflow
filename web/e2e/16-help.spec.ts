import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { people, shot, signedInPage } from './helpers.ts';

// The "?" with the answers: every link in them must open, and the circle must never cover a button.

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const circle = (page: Page) => page.getByRole('button', { name: 'Questions and answers' }).filter({ visible: true });
const panel = (page: Page) => page.getByRole('heading', { name: 'Questions and answers' });

for (const who of Object.keys(people) as (keyof typeof people)[]) {
  test(`every link in the answers opens for: ${who}`, async ({ browser }) => {
    const page = await signedInPage(browser, people[who]);
    await circle(page).click();
    await expect(panel(page)).toBeVisible();
    const answers = page.locator('.help-panel a');
    const links = new Set<string>();
    for (let i = 0; i < (await answers.count()); i++) links.add((await answers.nth(i).getAttribute('href')) ?? '');
    expect(links.size).toBeGreaterThan(0);

    for (const to of links) {
      await page.goto(to);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${to}$`));
      await expect(page.getByText(/Page not found|You do not have access/)).toHaveCount(0);
    }
    await page.context().close();
  });
}

test('the panel is found with the keyboard, read and closed again', async ({ browser }) => {
  const page = await signedInPage(browser, people.manager);
  await page.goto('/approvals');
  await circle(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search the questions' }).fill('holiday');
  await page.getByText('Who approves while I am on holiday?').click();
  await expect(page.getByText(/give your people another manager/)).toBeVisible();
  await shot(page, '21_questions_and_answers');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id} – ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(circle(page)).toBeFocused();
  await page.context().close();
});

test('on small screens the circle has its place in the bar and covers nothing', async ({ browser }) => {
  const page = await signedInPage(browser, people.manager);
  for (const width of [360, 390, 680, 900, 1120]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/expenses/new', '/approvals/70', '/approvals', '/']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(circle(page)).toBeVisible();
      const c = await circle(page).boundingBox();
      for (const button of await page.locator(':is(.form-actions, .decision-actions) .button').filter({ visible: true }).all()) {
        const b = await button.boundingBox();
        const apart = !b || !c || b.x + b.width <= c.x || c.x + c.width <= b.x || b.y + b.height <= c.y || c.y + c.height <= b.y;
        expect(apart, `"${await button.innerText()}" on ${path} at ${width}px`).toBe(true);
      }
    }
  }
  await page.context().close();
});
