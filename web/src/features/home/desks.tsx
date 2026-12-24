import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { approvalQueueQuery, myExpensesQuery, paymentsQuery } from '../../api/queries.ts';
import type { Dashboard, ExpenseListRow, PaymentItem } from '../../api/types.ts';
import { StatusStamp } from '../../components/Badges.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDay, formatMoney } from '../../lib/format.ts';
import { categoryLabel } from '../../lib/labels.ts';
import { greetingName } from '../../lib/text.ts';
import { totalAmount } from '../queue/filterQueue.ts';
import { Desk, type DeskSlip } from './Desk.tsx';

// What lies on the desk of each role. The numbers come from /dashboard, so the page speaks at once;
// the receipts arrive a moment later with the same request that the working page uses, so it opens from the cache.

type Also = readonly { to: string; label: string }[];
interface RoleDeskProps {
  dashboard: Dashboard;
  also: Also;
}

// The date stands in a sentence: the invisible word joiner keeps it from breaking after a hyphen
const oldest = (days: readonly string[]) => days.reduce((first, day) => (day < first ? day : first), days[0] ?? '').replaceAll('-', '-\u2060');

/** The manager: expenses of the team that wait for a decision. */
export function ApprovalsDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const queue = (useQuery(approvalQueueQuery()).data ?? []).filter((q) => !q.waitsForAnswer); // the same ones the server counts
  const first = queue[0];
  return (
    <Desk
      title={t('{{count}} expenses wait for you', { count: dashboard.counts.approvals })}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })}{' '}
          {queue.length > 0 &&
            t('{{total}} from {{count}} people, the oldest of {{date}}.', {
              total: formatMoney(totalAmount(queue)),
              count: new Set(queue.map((q) => q.employeeId)).size,
              date: oldest(queue.map((q) => q.expenseDate)),
            })}
        </>
      }
      action={{ to: first ? `/approvals/${first.id}` : '/approvals', label: t('Start with the oldest') }}
      also={also}
      slips={queue.map((q) => ({
        key: `a${q.id}`,
        to: `/approvals/${q.id}`,
        shop: q.vendorName,
        date: q.expenseDate,
        line: categoryLabel(q.category),
        amount: q.amount,
        foot: q.employeeName,
      }))}
    />
  );
}

/** One receipt for each person who waits for money. */
function byPerson(items: readonly PaymentItem[]): { id: number; name: string; items: PaymentItem[] }[] {
  const people = new Map<number, { id: number; name: string; items: PaymentItem[] }>();
  for (const item of items) {
    const person = people.get(item.employeeId) ?? { id: item.employeeId, name: item.employeeName, items: [] };
    person.items.push(item);
    people.set(item.employeeId, person);
  }
  return [...people.values()].sort((a, b) => totalAmount(b.items) - totalAmount(a.items));
}

/** The accountant (and the director, who pays the accountant): approved expenses that wait for money. */
export function PaymentsDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const items = (useQuery(paymentsQuery()).data ?? []).filter((p) => p.canPay);
  const people = byPerson(items);
  const total = items.length > 0 ? totalAmount(items) : (dashboard.accountant?.awaitingAmount ?? 0);
  return (
    <Desk
      title={total > 0 ? t('{{total}} to pay out', { total: formatMoney(total) }) : t('{{count}} payments wait for you', { count: dashboard.counts.payments })}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })}{' '}
          {people.length > 0 &&
            t('{{count}} people wait for their money, the first since {{date}}.', { count: people.length, date: oldest(items.map((p) => formatDay(p.approvedAt))) })}
        </>
      }
      action={{ to: '/payments', label: t('Go to payments') }}
      also={also}
      slips={people.map((p) => ({
        key: `p${p.id}`,
        to: `/payments?emp=${p.id}`,
        shop: p.name,
        line: t('{{count}} expenses', { count: p.items.length }),
        amount: totalAmount(p.items),
      }))}
    />
  );
}

/** The administrator: people who registered and cannot sign in yet. */
export function AccountsDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const pending = dashboard.attention.filter((item) => item.key.startsWith('u'));
  return (
    <Desk
      title={t('{{count}} new accounts to activate', { count: dashboard.counts.pendingAccounts })}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })} {t('These people have registered and cannot sign in yet.')}
        </>
      }
      action={{ to: pending.length === 1 && pending[0] ? pending[0].to : '/employees', label: t('Activate accounts') }}
      also={also}
      slips={pending.map((item) => ({ key: item.key, to: item.to, shop: item.label.split('@')[0] ?? item.label, line: item.note, amount: null }))}
    />
  );
}

/** The first days of a new company: three things, and people can start. The list disappears when all are done. */
export function SetupDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const setup = dashboard.admin?.setup;
  if (!setup) return null;
  const steps = [
    { done: setup.hasCompanyAccount, to: '/company', label: t('Bank account of the company') },
    { done: setup.hasPeople, to: '/employees/import', label: t('List of people') },
    { done: setup.hasAccountant, to: '/employees', label: t('Who is the accountant') },
  ];
  const next = steps.find((s) => !s.done);
  return (
    <Desk
      title={t('Almost ready to work')}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })}{' '}
          {next?.to === '/company'
            ? t('Add the account from which people are paid back.')
            : next?.to === '/employees/import'
              ? t('Copy the list of people from Excel, and each gets an invitation.')
              : t('Open the person who pays the money back and give the right of an accountant. It cannot be you: whoever gives rights does not pay.')}
        </>
      }
      action={next && { to: next.to, label: next.to === '/company' ? t('Add the account') : next.to === '/employees/import' ? t('Add people') : t('Choose the accountant') }}
      also={also}
      aside={
        <div className="slip torn setup-slip">
          <p className="slip-shop">{t('To start')}</p>
          <hr />
          <ul>
            {steps.map((s) => (
              <li key={s.to} className={s.done ? 'is-done' : undefined}>
                <Link to={s.to}>{s.label}</Link>
                {s.done ? <Icon name="tick" /> : <span className="setup-box" />}
                <span className="visually-hidden">{s.done ? t('done') : t('not done yet')}</span>
              </li>
            ))}
          </ul>
        </div>
      }
    />
  );
}

/** The administrator when no account waits: can everybody sign in? */
export function PeopleDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const people = dashboard.admin?.activeEmployees ?? 0;
  const missing = dashboard.admin?.notJoined ?? 0;
  return (
    <Desk
      title={missing > 0 ? t('{{count}} people have not joined yet', { count: missing }) : t('Everyone can sign in')}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })}{' '}
          {missing > 0
            ? t('Send them invitations: each person creates a password and can start.')
            : t('{{count}} people work here, and no new account is waiting.', { count: people })}
        </>
      }
      action={missing > 0 ? { to: '/employees/invitations', label: t('Invite them') } : { to: '/employees', label: t('Open the list of people') }}
      also={also}
    />
  );
}

const isOpen = (e: ExpenseListRow) => e.status !== 'Paid';

/** Everyone else, and also those whose work is done: their own money. */
export function OwnDesk({ dashboard, also }: RoleDeskProps) {
  const { t } = useTranslation();
  const mine = useQuery(myExpensesQuery()).data?.items ?? [];
  const total = (status: ExpenseListRow['status']) => dashboard.myExpenses.find((s) => s.status === status);
  const owed = totalAmount([{ amount: total('Submitted')?.sum ?? 0 }, { amount: total('Approved')?.sum ?? 0 }]);
  const hasAny = dashboard.myExpenses.some((s) => s.count > 0);
  const toFix = dashboard.attention.filter((item) => item.key.startsWith('f'));
  const firstToFix = toFix[0];

  const title =
    owed > 0
      ? t('The company owes you {{total}}', { total: formatMoney(owed) })
      : hasAny
        ? t('Everything is paid back')
        : t('Nothing waits for you');
  const text =
    toFix.length > 0
      ? t('{{count}} expenses wait for you, and only then the money moves on.', { count: toFix.length })
      : owed > 0
        ? t('Waiting for your manager: {{waiting}}. Waiting for accounting: {{approved}}.', { waiting: formatMoney(total('Submitted')?.sum ?? 0), approved: formatMoney(total('Approved')?.sum ?? 0) })
        : t('Paid for something at work? Add the document and get the money back.');

  // First what came back, then what is on its way; when nothing is open, the last paid ones
  const fixIds = new Set(toFix.map((item) => Number(item.label.slice(1))));
  const open = mine.filter(isOpen);
  const firstIsQuestion = mine.some((e) => e.waitsForAnswer && `#${e.id}` === firstToFix?.label);
  const shown = open.length > 0 ? [...open.filter((e) => fixIds.has(e.id)), ...open.filter((e) => !fixIds.has(e.id))] : mine;
  const slips: DeskSlip[] = shown.map((e) => ({
    key: `e${e.id}`,
    to: `/expenses/${e.id}`,
    shop: e.vendorName,
    date: e.expenseDate,
    line: categoryLabel(e.category),
    amount: e.amount,
    // The stamp says what exactly is wrong, so it does not argue with the status of the expense
    stamp: fixIds.has(e.id) ? <span className="stamp status-rejected">{e.waitsForAnswer ? t('Question') : e.receiptCount === 0 ? t('No document') : t('Correct')}</span> : <StatusStamp status={e.status} />,
  }));

  return (
    <Desk
      title={title}
      text={
        <>
          {t('Hello, {{name}}.', { name: greetingName(dashboard.displayName) })} {text}
        </>
      }
      action={firstToFix ? { to: firstToFix.to, label: firstIsQuestion ? t('Answer about expense {{number}}', { number: firstToFix.label }) : t('Correct expense {{number}}', { number: firstToFix.label }) } : { to: '/expenses/new', label: t('New expense') }}
      also={also}
      slips={slips}
    />
  );
}
