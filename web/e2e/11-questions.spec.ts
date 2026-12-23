import { expect, test } from '@playwright/test';
import { people, shot, signedInPage } from './helpers.ts';

// A question does not reject an expense, and a mistake found late does not have to be paid.
// The demo data has an open question about expense #70 of Paulius and an answer about #64.

test('an open question is answered, and a mistake found by the accountant comes back', async ({ browser }) => {
  // 1. The employee is told about the question on the home page
  const worker = await signedInPage(browser, people.employee);
  await worker.getByRole('link', { name: 'Answer about expense #70' }).click();
  const question = worker.getByRole('region', { name: 'Question from your manager' });
  await expect(question.getByText('Eglė Petrauskienė asks')).toBeVisible();
  await shot(worker, '20_question');
  await question.getByRole('button', { name: 'Send the answer' }).click();
  await expect(question.getByText('Write 2 to 300 characters.')).toBeVisible();
  await question.getByLabel('Your answer').fill('The port of Klaipėda');
  await question.getByRole('button', { name: 'Send the answer' }).click();
  await expect(question).toHaveCount(0);
  await expect(worker.getByRole('list', { name: 'Progress' }).getByText('The port of Klaipėda')).toBeVisible();

  // 2. The manager reads the answer in the list and approves
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/approvals');
  await manager.getByRole('link', { name: /The port of Klaipėda/ }).click();
  await expect(manager.getByRole('article', { name: 'Expense #70' }).getByText('The port of Klaipėda')).toBeVisible();
  await shot(manager, '21_answer');
  await manager.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(manager.getByText('Expense #70 approved.')).toBeVisible();

  // 3. The accountant sees a mistake and sends it back
  const accountant = await signedInPage(browser, people.accountant);
  await accountant.goto('/expenses/70');
  await accountant.getByRole('button', { name: 'Found a mistake? Send it back' }).click();
  await accountant.getByLabel('What should Paulius Jankauskas correct?').fill('The category should be transport');
  await accountant.getByRole('button', { name: 'Send back', exact: true }).click();
  await expect(accountant.getByText('Expense #70 went back to Paulius Jankauskas.')).toBeVisible();

  // 4. The employee can correct it, but not delete it any more
  await worker.goto('/expenses/70');
  await expect(worker.getByText('Gabija Žukauskienė returned this expense')).toBeVisible();
  await expect(worker.getByRole('link', { name: 'Edit' })).toBeVisible();
  await expect(worker.getByRole('button', { name: 'Delete' })).toHaveCount(0);
});

test('the manager asks, and the expense moves to those that wait for an answer', async ({ browser }) => {
  const manager = await signedInPage(browser, people.manager);
  await manager.goto('/approvals');
  await expect(manager.getByText(/Reminds you: waiting \d+ days/)).toBeVisible(); // from the demo data
  await manager.getByRole('link', { name: /Trijų upių viešbutis/ }).click();
  const expense = manager.getByRole('article', { name: 'Expense #63' });
  await expense.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(expense.getByText('Write the question, 5 to 300 characters.')).toBeVisible();
  await expense.getByLabel('Comment').fill('How many guests stayed there?');
  await expense.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(manager.getByText('Your question about expense #63 is sent.')).toBeVisible();

  const list = manager.getByRole('list', { name: 'Expenses to approve' });
  await expect(list.getByText('You asked and wait for an answer')).toBeVisible();
  await expect(list.getByRole('link').last()).toHaveAccessibleName(/Trijų upių viešbutis|Ridvo/); // the asked ones are at the end
});

test('an expense that has waited for three days can be reminded about once', async ({ browser }) => {
  const worker = await signedInPage(browser, people.employee);
  await worker.goto('/expenses/71');
  await worker.getByRole('button', { name: 'Remind' }).click();
  await expect(worker.getByText('Your manager will see this expense first.')).toBeVisible();
  await expect(worker.getByRole('button', { name: 'Remind' })).toHaveCount(0);
  await expect(worker.getByRole('list', { name: 'Progress' }).getByText('Reminder')).toBeVisible();
});
