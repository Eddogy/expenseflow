import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { approvalQueueQuery, dashboardQuery, latestChangesQuery, myExpensesQuery, paymentsQuery, waitingTimesQuery } from '../api/queries.ts';
import type { Dashboard } from '../api/types.ts';
import { useRoles } from '../auth/useAuth.ts';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { AccountsDesk, ApprovalsDesk, OwnDesk, PaymentsDesk, PeopleDesk, SetupDesk } from '../features/home/desks.tsx';
import { News } from '../features/home/News.tsx';
import { OwnMoney } from '../features/home/OwnMoney.tsx';
import { RecentChanges } from '../features/home/RecentChanges.tsx';
import { SpentMonths } from '../features/home/SpentMonths.tsx';
import { useFirstVisit } from '../lib/firstVisit.ts';

// Home answers one question: what do I do now? The desk at the top has the work, under it are only two quiet parts.
// The server prepares the part of each role (the others are null), here it is only shown.

export function HomePage() {
  const { t } = useTranslation();
  const roles = useRoles();
  const query = useQuery(dashboardQuery());

  // The list for the desk is asked for together with the numbers and not after them:
  // the page is ready one trip to the server earlier, and the receipts do not push it down when they come.
  const lists = [
    useQuery({ ...approvalQueueQuery(), enabled: roles.includes('Manager') }),
    useQuery({ ...paymentsQuery(), enabled: roles.includes('Accountant') }),
    useQuery({ ...latestChangesQuery(), enabled: roles.includes('Administrator') }),
    useQuery({ ...myExpensesQuery(), enabled: roles.every((role) => role === 'Employee') }),
    useQuery(waitingTimesQuery()),
  ];
  if (query.isPending || lists.some((list) => list.isLoading)) return <><PageHeader title={t('Home')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('Home')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <HomeView dashboard={query.data} />;
}

function HomeView({ dashboard }: { dashboard: Dashboard }) {
  const { t } = useTranslation();
  const animate = useFirstVisit('home'); // the receipts fall on the desk only the first time in a visit
  const { manager, accountant, admin, counts, myExpenses, news } = dashboard;
  const hasOwn = myExpenses.some((s) => s.count > 0);

  // A person can have several roles: the first work with something waiting gets the desk, the rest becomes links
  const work = [
    { Desk: ApprovalsDesk, count: counts.approvals, to: '/approvals', label: t('Approvals: {{count}}', { count: counts.approvals }) },
    { Desk: PaymentsDesk, count: counts.payments, to: '/payments', label: t('Payments: {{count}}', { count: counts.payments }) },
    { Desk: AccountsDesk, count: counts.pendingAccounts, to: '/employees', label: t('New accounts: {{count}}', { count: counts.pendingAccounts }) },
  ].filter((w) => w.count > 0);
  const Desk = work[0]?.Desk ?? (admin === null ? OwnDesk : admin.setup === null ? PeopleDesk : SetupDesk);
  const also = work.slice(1);
  if (Desk !== OwnDesk && counts.toFix > 0) also.push({ Desk: OwnDesk, count: counts.toFix, to: '/expenses?status=Rejected', label: t('To correct: {{count}}', { count: counts.toFix }) });

  return (
    <div className={animate ? 'home is-first' : 'home'}>
      <Desk dashboard={dashboard} also={also} />
      <div className="home-cols">
        {accountant !== null ? (
          <SpentMonths title={t('What the company spent')} months={accountant.months} report="/reports/monthly" wait="accountant" />
        ) : manager !== null ? (
          <SpentMonths title={t('What the team spent')} months={manager.months} report="/reports/department" wait="manager" />
        ) : admin !== null ? (
          <RecentChanges />
        ) : (
          news.length > 0 && <News items={news} />
        )}
        {hasOwn && <OwnMoney totals={myExpenses} />}
      </div>
    </div>
  );
}
