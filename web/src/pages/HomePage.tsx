import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { dashboardQuery } from '../api/queries.ts';
import type { Dashboard, MonthTotal } from '../api/types.ts';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { MonthBars } from '../components/MonthBars.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { AccountsDesk, ApprovalsDesk, OwnDesk, PaymentsDesk } from '../features/home/desks.tsx';
import { OwnMoney } from '../features/home/OwnMoney.tsx';
import { RecentChanges } from '../features/home/RecentChanges.tsx';
import { useFirstVisit } from '../lib/firstVisit.ts';

// Home answers one question: what do I do now? The desk at the top has the work, under it are only two quiet parts.
// The server prepares the part of each role (the others are null), here it is only shown.

export function HomePage() {
  const { t } = useTranslation();
  const query = useQuery(dashboardQuery());
  if (query.isPending) return <><PageHeader title={t('Home')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('Home')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <HomeView dashboard={query.data} />;
}

function HomeView({ dashboard }: { dashboard: Dashboard }) {
  const { t } = useTranslation();
  const animate = useFirstVisit('home'); // the receipts fall on the desk only the first time in a visit
  const { manager, accountant, admin, counts, myExpenses } = dashboard;
  const hasOwn = myExpenses.some((s) => s.count > 0);

  // A person can have several roles: the first work with something waiting gets the desk, the rest becomes links
  const work = [
    { Desk: ApprovalsDesk, count: counts.approvals, to: '/approvals', label: t('Approvals: {{count}}', { count: counts.approvals }) },
    { Desk: PaymentsDesk, count: counts.payments, to: '/payments', label: t('Payments: {{count}}', { count: counts.payments }) },
    { Desk: AccountsDesk, count: counts.pendingAccounts, to: '/admin/users', label: t('New accounts: {{count}}', { count: counts.pendingAccounts }) },
  ].filter((w) => w.count > 0);
  const Desk = work[0]?.Desk ?? OwnDesk;
  const also = work.slice(1);
  if (work.length > 0 && counts.toFix > 0) also.push({ Desk: OwnDesk, count: counts.toFix, to: '/expenses?status=Rejected', label: t('To correct: {{count}}', { count: counts.toFix }) });

  return (
    <div className={animate ? 'home is-first' : 'home'}>
      <Desk dashboard={dashboard} also={also} />
      <div className="home-cols">
        {accountant !== null ? (
          <MonthsPart title={t('What the company spent')} months={accountant.months} link />
        ) : manager !== null ? (
          <MonthsPart title={t('What the team spent')} months={manager.months} />
        ) : (
          admin !== null && <RecentChanges />
        )}
        {/* An employee has no list of the latest expenses here: they already lie on the desk */}
        {hasOwn && <OwnMoney totals={myExpenses} />}
      </div>
    </div>
  );
}

/** Six months of spending; for the accountant every month opens its report. */
function MonthsPart({ title, months, link = false }: { title: string; months: readonly MonthTotal[]; link?: boolean }) {
  return (
    <section aria-labelledby="home-months">
      <h2 id="home-months">{title}</h2>
      <MonthBars
        label={title}
        months={months.map((m, i) => {
          const [year, month] = m.month.split('-').map(Number); // "2026-11"
          return {
            key: m.month,
            month: (month ?? 1) - 1,
            total: link ? m.done : m.done + m.waiting, // the report of a month counts only approved expenses
            now: i === months.length - 1,
            to: link ? `/reports/monthly?year=${year}&month=${month}` : undefined,
          };
        })}
      />
    </section>
  );
}
