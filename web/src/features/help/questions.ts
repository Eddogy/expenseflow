// The questions people ask most, with answers that only repeat what the program really does.
// No artificial intelligence: it costs nothing, works without a server and never makes up a rule about money.
import type { TextKey } from '../../i18n/index.ts';
import type { Role } from '../../api/types.ts';

export interface Question {
  ask: TextKey;
  answer: TextKey;
  /** Who needs it; nobody named – everybody. */
  roles?: readonly Role[];
  /** On these pages the question comes first. */
  pages: RegExp;
  /** The page where it is done. */
  link?: { to: string; label: TextKey };
}

const MANAGER: readonly Role[] = ['Manager'];
const ACCOUNTANT: readonly Role[] = ['Accountant'];
const ADMIN: readonly Role[] = ['Administrator'];

const FORM = /^\/expenses\/(new|\d+\/edit)/;
const ONE_EXPENSE = /^\/expenses\/\d+$/;

export const questions: readonly Question[] = [
  // Everybody
  {
    ask: 'When will I get my money back?',
    answer: 'First your manager approves the expense, then accounting pays it into your bank account. The page of the expense shows where it is now.',
    pages: /^\/(expenses(\/\d+)?)?$/,
    link: { to: '/expenses', label: 'My expenses' },
  },
  {
    ask: "I paid with the company's card. What now?",
    answer: "Submit it with the document as usual and tick that the company's bank card paid. Your manager approves it, and nothing is paid back to you.",
    pages: FORM,
  },
  {
    ask: 'Which document should I ask for?',
    answer: 'A VAT invoice with the name and the code of the company. With a receipt the company does not get the VAT back, except for fuel up to €150 when the company is printed on the receipt.',
    pages: FORM,
  },
  {
    ask: 'What if I have lost the receipt?',
    answer: 'Ask the seller for an invoice. If that does not work, add a screenshot of the payment from your bank: without any document your manager cannot approve the expense.',
    pages: /^\/expenses\/(new|\d+)/,
  },
  {
    ask: 'The seller is not on the list. What now?',
    answer: 'Press "Not in the list – add by VAT number" and enter its VAT number. The name comes from the public EU register. If the seller has no VAT number, ask accounting to add it.',
    pages: FORM,
  },
  {
    ask: 'How old can an expense be?',
    answer: 'Up to 90 days.',
    pages: FORM,
  },
  {
    ask: 'How do I get per diems for a trip?',
    answer: 'Start a new expense and choose "Per diem". Enter the country and when you left and came back: the amount is calculated from the official rates, and no document is needed.',
    pages: FORM,
    link: { to: '/expenses/new/trip', label: 'Per diem' },
  },
  {
    ask: 'Can I correct an expense?',
    answer: 'Yes, until your manager approves it. A rejected expense can be corrected too: then it goes to your manager again.',
    pages: ONE_EXPENSE,
  },
  {
    ask: 'My manager does not answer. What can I do?',
    answer: 'Three days after you submitted the expense, the button "Remind" appears on its page. It moves the expense to the top of the list of your manager and works once.',
    pages: /^\/expenses/,
  },
  {
    ask: 'My manager has asked me something. Is the expense rejected?',
    answer: 'No, it only waits for you. Open it and answer, or correct the expense, and it returns to your manager.',
    pages: ONE_EXPENSE,
  },
  {
    ask: 'Who sees my expenses?',
    answer: 'You, the manager who approves them, and accounting. The administrator sees the expenses too, but not the documents.',
    pages: /^\/(my-data)$/,
    link: { to: '/privacy', label: 'Privacy notice' },
  },
  {
    ask: 'My bank account has changed. Where do I write it?',
    answer: 'Tell your administrator: only they can change it, so that nobody sends your money elsewhere. "My data" shows the account we have now.',
    pages: /^\/my-data$/,
    link: { to: '/my-data', label: 'My data' },
  },

  // Managers
  {
    ask: 'Ask or reject?',
    answer: 'Ask when something is not clear: the expense stays in your list and waits for the answer. Reject when it cannot be paid as it is: the person reads why and can correct it.',
    roles: MANAGER,
    pages: /^\/approvals/,
  },
  {
    ask: 'What do the warnings mean?',
    answer: 'They do not stop you. A possible duplicate, a project over its budget, a receipt where an invoice is needed: look at it and decide yourself.',
    roles: MANAGER,
    pages: /^\/approvals/,
  },
  {
    ask: 'Why can I not approve an expense?',
    answer: 'It has no document yet, or it is your own: somebody else approves that one.',
    roles: MANAGER,
    pages: /^\/approvals/,
  },
  {
    ask: 'Who approves while I am on holiday?',
    answer: 'The administrator can give your people another manager for that time. Then the expenses that wait move to that person.',
    roles: MANAGER,
    pages: /^\/approvals/,
  },

  // Accounting
  {
    ask: 'How do I pay several people at once?',
    answer: 'Tick the expenses in "Payments". Then either pay through the bank or make a file and upload it to your bank yourself.',
    roles: ACCOUNTANT,
    pages: /^\/payments/,
    link: { to: '/payments', label: 'Payments' },
  },
  {
    ask: 'The bank has not answered. Is it paid?',
    answer: 'Nobody knows yet, so these expenses cannot be paid again. Open the payment order: it asks the bank again and says what has happened.',
    roles: ACCOUNTANT,
    pages: /^\/payments/,
  },
  {
    ask: 'I found a mistake in an approved expense. What now?',
    answer: 'Open the expense and press "Send back". Write what is wrong: the person corrects it, and the manager approves it again.',
    roles: ACCOUNTANT,
    pages: /^\/(payments|all-expenses|expenses\/\d+)/,
  },
  {
    ask: 'How much VAT comes back?',
    answer: 'The monthly report counts it: all of it with a VAT invoice, half for entertaining guests, nothing with other documents. It also names the sellers whose VAT was lost.',
    roles: ACCOUNTANT,
    pages: /^\/reports\/monthly/,
    link: { to: '/reports/monthly', label: 'Monthly report' },
  },
  {
    ask: 'How do I move a month to our accounting program?',
    answer: 'Open the monthly report and find "Download the month": a PDF to read, and CSV and XML files for Excel and other programs.',
    roles: ACCOUNTANT,
    pages: /^\/(reports\/monthly|all-expenses)/,
    link: { to: '/reports/monthly', label: 'Monthly report' },
  },

  // Administrator
  {
    ask: 'How do I add many people at once?',
    answer: 'Copy the table from Excel and paste it as a list. Every person then gets a link that works once, for 14 days.',
    roles: ADMIN,
    pages: /^\/employees/,
    link: { to: '/employees/import', label: 'Add people from a list' },
  },
  {
    ask: 'Somebody has forgotten their password. What do I do?',
    answer: 'Open the person and create a link for a new password. Give it to them yourself: it works once.',
    roles: ADMIN,
    pages: /^\/employees/,
    link: { to: '/employees', label: 'People' },
  },
  {
    ask: 'Somebody is leaving the company. What do I do?',
    answer: 'Open the person and press "Deactivate". They cannot sign in any more, and their expenses stay for accounting.',
    roles: ADMIN,
    pages: /^\/employees/,
    link: { to: '/employees', label: 'People' },
  },
  {
    ask: 'Can people sign in with Microsoft or Google?',
    answer: 'Yes. Whoever takes care of the server connects it once, then a button appears on the sign-in page. Only people from your list get in.',
    roles: ADMIN,
    pages: /^\/(employees|company)/,
  },
];

/** What this person may ask, the questions about the open page first. */
export function questionsFor(roles: readonly Role[], path: string): { here: Question[]; others: Question[] } {
  const mine = questions.filter((q) => !q.roles || q.roles.some((role) => roles.includes(role)));
  // The questions of the own role before those of everybody: a manager on "Approvals" came for the first
  const ordered = [...mine.filter((q) => q.roles), ...mine.filter((q) => !q.roles)];
  return { here: ordered.filter((q) => q.pages.test(path)), others: ordered.filter((q) => !q.pages.test(path)) };
}
