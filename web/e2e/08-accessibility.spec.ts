import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';
import { people, signedInPage } from './helpers.ts';

// Every main page is checked against WCAG 2.1 AA: contrast, labels, heading order, names of buttons.
// The tool finds only part of the problems, but those it finds are real ones.

// The stamp on the sign-in page fades in; half-faded text would be reported as too pale
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const pages: Record<keyof typeof people, string[]> = {
  employee: ['/', '/expenses', '/expenses/70', '/expenses/70/edit', '/expenses/new', '/expenses/new/trip', '/expenses/78', '/password', '/my-data', '/privacy', '/no-such-page'],
  manager: ['/', '/approvals', '/approvals/70', '/reports/department'],
  accountant: ['/', '/all-expenses', '/payments', '/vendors', '/vendors/1', '/vendors/new', '/projects', '/projects/4', '/projects/new', '/reports/monthly'],
  admin: ['/', '/employees', '/employees/3', '/employees/new', '/employees/import', '/employees/invitations', '/company', '/admin/audit'],
};

const AT_ONCE = 3; // tabs; one by one the accountant's ten pages take a minute

/** Opens the pages in a few tabs and returns what is wrong with them. */
async function problemsOf(context: BrowserContext, paths: string[]): Promise<string[]> {
  const waiting = [...paths];
  const problems: string[] = [];
  const work = async () => {
    const page = await context.newPage();
    for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      problems.push(...violations.map((v) => `${path}: ${v.id} – ${v.help} (${v.nodes.length}×, ${v.nodes[0]?.target.join(' ')})`));
    }
    await page.close();
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return problems;
}

for (const [who, paths] of Object.entries(pages) as [keyof typeof people, string[]][]) {
  test(`accessibility: ${who}`, async ({ browser }) => {
    const page = await signedInPage(browser, people[who]);
    expect(await problemsOf(page.context(), paths)).toEqual([]);
  });
}

test('accessibility: pages without signing in', async ({ context }) => {
  expect(await problemsOf(context, ['/login', '/register', '/reset-password', '/welcome'])).toEqual([]);
});
