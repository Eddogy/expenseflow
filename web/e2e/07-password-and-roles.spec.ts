import { expect, test, type Page } from '@playwright/test';
import { login, people, signedInPage, todayLt } from './helpers.ts';

/** Finds a person in the list and opens them. */
async function openPerson(admin: Page, email: string): Promise<void> {
  await admin.goto('/employees');
  await admin.getByRole('searchbox', { name: 'Search' }).fill(email);
  await admin.getByRole('row', { name: email }).getByRole('link').click();
  await expect(admin.getByRole('heading', { name: 'Sign-in and rights' })).toBeVisible();
}

// A forgotten password: the administrator hands over a one-time link and never learns the new password.
const PERSON = 'dovydas.urbonas@logitera.lt';

test('a forgotten password: the administrator gives a link, the employee sets a new one', async ({ browser }) => {
  const viaLink = `Aa1!${crypto.randomUUID()}`;
  const own = `Bb2!${crypto.randomUUID()}`;

  const admin = await signedInPage(browser, people.admin);
  await openPerson(admin, PERSON);
  await admin.getByRole('button', { name: 'New password' }).click();
  await admin.getByRole('button', { name: 'Create the link' }).click();
  const link = admin.getByRole('textbox', { name: 'Link' });
  await expect(link).toHaveValue(/#user=/); // the window opens a moment before the link is in the field
  const url = await link.inputValue();

  // The employee opens it in their own browser
  const employee = await (await browser.newContext()).newPage();
  await employee.goto(url);
  await employee.getByLabel('New password', { exact: true }).fill(viaLink);
  await employee.getByLabel('Repeat the new password').fill(viaLink);
  await employee.getByRole('button', { name: 'Save the password' }).click();
  await expect(employee.getByText('Password changed. Sign in.')).toBeVisible();
  await login(employee, PERSON, viaLink);
  await expect(employee.getByRole('button', { name: /User menu/ })).toBeVisible();

  // The same link does not work twice
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await stranger.getByLabel('New password', { exact: true }).fill(own);
  await stranger.getByLabel('Repeat the new password').fill(own);
  await stranger.getByRole('button', { name: 'Save the password' }).click();
  await expect(stranger.getByText(/The link has expired/)).toBeVisible();

  // Changing it yourself: a wrong current password is reported at its own field, then it works and you stay signed in
  await employee.goto('/password');
  await employee.getByLabel('Current password').fill('WrongPassword1!');
  await employee.getByLabel('New password', { exact: true }).fill(own);
  await employee.getByLabel('Repeat the new password').fill(own);
  await employee.getByRole('button', { name: 'Change the password' }).click();
  await expect(employee.getByText('The current password is wrong.')).toBeVisible();
  await employee.getByLabel('Current password').fill(viaLink);
  await employee.getByRole('button', { name: 'Change the password' }).click();
  await expect(employee.getByText('Password changed.')).toBeVisible();
  await employee.reload();
  await expect(employee.getByRole('button', { name: /User menu/ })).toBeVisible();
});

test('an accountant who is also a manager sees both menus', async ({ browser }) => {
  const admin = await signedInPage(browser, people.admin);
  await openPerson(admin, people.accountant);
  await admin.getByRole('checkbox', { name: 'Manager' }).check();
  // One person never both gives rights and pays
  await expect(admin.getByRole('checkbox', { name: 'Administrator' })).toBeDisabled();
  await admin.getByRole('button', { name: 'Save the rights' }).click();
  await expect(admin.getByText(/Rights saved/)).toBeVisible();

  const both = await signedInPage(browser, people.accountant);
  await expect(both.getByRole('link', { name: /Payments/ }).first()).toBeVisible();
  await both.getByRole('link', { name: /Approvals/ }).first().click();
  await expect(both).toHaveURL(/\/approvals$/);
  await expect(both.getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
});

test('a new colleague: registers, the administrator adds them and gives the rights, then they sign in', async ({ browser }) => {
  const email = 'ona.naujoke@logitera.lt';
  const password = `Cc3!${crypto.randomUUID()}`;

  const colleague = await (await browser.newContext()).newPage();
  await colleague.goto('/register');
  await colleague.getByLabel('Work email').fill(email);
  await colleague.getByLabel('Password', { exact: true }).fill(password);
  await colleague.getByLabel('Repeat the password').fill(password);
  await colleague.getByRole('button', { name: 'Create an account' }).click();
  await expect(colleague.getByText(/Your registration is received/)).toBeVisible();

  // The first page of the administrator says that somebody waits
  const admin = await signedInPage(browser, people.admin);
  await admin.getByRole('link', { name: 'Activate accounts' }).click();
  await admin.getByRole('listitem').filter({ hasText: email }).getByRole('link', { name: 'Create an employee record' }).click();

  // The email is already there, so it cannot be mistyped
  await expect(admin.getByLabel('Email')).toHaveValue(email);
  await admin.getByLabel('First name').fill('Ona');
  await admin.getByLabel('Last name').fill('Naujokė');
  await admin.getByLabel('Phone').fill('+37037000199');
  await admin.getByLabel('Position').fill('Klientų vadybininkė');
  await admin.getByLabel('Department').fill('Pardavimai');
  await admin.getByLabel('IBAN').fill('LT121000011101001000');
  await admin.getByLabel('Hired').fill(todayLt());
  await admin.getByLabel('Manager').selectOption({ label: 'Eglė Petrauskienė – Pardavimų vadovė' });
  await admin.getByRole('button', { name: 'Save', exact: true }).click();

  // The rights are on the page that opens next
  await admin.getByRole('button', { name: 'Activate' }).click();
  await expect(admin.getByText('Ona can sign in now.')).toBeVisible();
  await expect(admin.getByRole('button', { name: 'New password' })).toBeVisible();

  await login(colleague, email, password);
  await expect(colleague.getByRole('button', { name: /User menu/ })).toBeVisible();
});
