import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { t } from '../i18n/index.ts';
import { dashboardQuery } from '../api/queries.ts';
import type { Dashboard } from '../api/types.ts';
import { StatusBadge } from '../components/Badges.tsx';
import { ClickableRow } from '../components/ClickableRow.tsx';
import { ErrorNotice, Loading } from '../components/Feedback.tsx';
import { FlowBackground } from '../components/FlowBackground.tsx';
import { PageHeader } from '../components/PageHeader.tsx';
import { AttentionPanel } from '../features/home/AttentionPanel.tsx';
import { MoneyFlow } from '../features/home/MoneyFlow.tsx';
import { MonthlyChart } from '../features/home/MonthlyChart.tsx';
import { RecentChanges } from '../features/home/RecentChanges.tsx';
import { cameFrom } from '../lib/backTarget.ts';
import { useFirstVisit } from '../lib/firstVisit.ts';
import { formatDate, formatMoney, formatNumber } from '../lib/format.ts';
import { greetingName } from '../lib/text.ts';

// Home. The server prepares the part of each role (the others are null), here it is only shown.

export function HomePage() {
  const { t } = useTranslation();
  const query = useQuery(dashboardQuery());
  if (query.isPending) return <><PageHeader title={t('Home')} /><Loading /></>;
  if (query.isError) return <><PageHeader title={t('Home')} /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <HomeView dashboard={query.data} />;
}

/** The most important sentence of the header depends on the highest role. */
function headline(d: Dashboard): ReactNode {
  if (d.manager) return <>{t('Waiting for your decision:')} <b>{t('{{count}} expenses', { count: d.manager.pendingApprovals })}</b>{d.manager.withWarnings > 0 && `, ${t('{{count}} with warnings', { count: d.manager.withWarnings })}`}.</>;
  if (d.accountant) return <>{t('Waiting for payment:')} <b>{t('{{count}} expenses', { count: d.accountant.awaitingCount })}</b>, <b>{formatMoney(d.accountant.awaitingAmount)}</b>.</>;
  if (d.admin) return d.admin.pendingAccounts > 0 ? <>{t('Waiting for activation:')} <b>{t('{{count}} accounts', { count: d.admin.pendingAccounts })}</b>.</> : t('No new accounts to activate.');
  // For an employee: how much will still be paid back. What waits for their action is already in "Needs your attention"
  const owed = d.myExpenses.filter((s) => s.status === 'Submitted' || s.status === 'Approved').reduce((sum, s) => sum + s.sum, 0);
  return owed > 0 ? <>{t('The company still owes you')} <b>{formatMoney(owed)}</b>.</> : t('All your expenses have been paid.');
}

/** One action in the header, by the same role as the sentence. */
function headerAction(d: Dashboard): ReactNode {
  if (d.manager && d.manager.pendingApprovals > 0) return <Link to="/approvals" className="button button-main">{t('Open the queue')}</Link>;
  if (d.accountant && d.accountant.awaitingCount > 0) return <Link to="/payments" className="button button-main">{t('Pay')}</Link>;
  if (d.admin && d.admin.pendingAccounts > 0) return <Link to="/admin/users" className="button button-main">{t('Activate accounts')}</Link>;
  return null;
}

function HomeView({ dashboard }: { dashboard: Dashboard }) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where "← Back" leads
  const animate = useFirstVisit('home'); // entry animations only the first time in a visit
  const { manager, accountant, admin, attention, myExpenses, recentExpenses } = dashboard;
  const myTotal = myExpenses.reduce((sum, s) => sum + s.count, 0);
  // The administrator submits no expenses, so an empty "My expenses" is not shown to them
  const showMine = admin === null || myTotal > 0;

  return (
    <div className={animate ? 'home is-first' : 'home'}>
      {/* The sentence is in one <span>: the subtitle spaces its children out, and a sentence must stay whole */}
      <PageHeader title={t('Hello, {{name}}', { name: greetingName(dashboard.displayName) })} docTitle={t('Home')} subtitle={<span>{headline(dashboard)}</span>} actions={headerAction(dashboard)} background={<FlowBackground />} />

      {/* How much waits is already in the header, so here is only the chart or the numbers of the system */}
      {manager !== null && (
        <section className="home-part" aria-label={t('Team expenses')}>
          {/* Only the expenses of the manager's own team, as in "Team report" */}
          <MonthlyChart title={t('Team expenses over 6 months')} data={manager.months} embedded />
        </section>
      )}

      {accountant !== null && (
        <section className="home-part" aria-label={t('Company expenses')}>
          <MonthlyChart title={t('Company expenses over 6 months')} data={accountant.months} embedded />
        </section>
      )}

      {admin !== null && (
        <section className="home-part" aria-label={t('System')}>
          <dl className="facts-list">
            <div>
              <dt>{t('Active employees')}</dt>
              <dd>
                <Link to="/employees">{formatNumber(admin.activeEmployees)}</Link> <span className="muted">{t('of {{totalEmployees}}', { totalEmployees: formatNumber(admin.totalEmployees) })}</span>
              </dd>
            </div>
            <div>
              <dt>{t('Active projects')}</dt>
              <dd>
                <Link to="/projects">{formatNumber(admin.activeProjects)}</Link> <span className="muted">{t('of {{totalProjects}}', { totalProjects: formatNumber(admin.totalProjects) })}</span>
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Without expenses there is an invitation to add one, because an empty bar would say nothing */}
      {showMine &&
        (myTotal > 0 ? (
          <MoneyFlow totals={myExpenses} animate={animate} />
        ) : (
          <section className="home-part" aria-labelledby="home-mine">
            <div className="home-card-head">
              <h2 id="home-mine">{t('My expenses')}</h2>
            </div>
            <p className="home-empty">
              {t('You have no expenses yet.')} <Link to="/expenses/new">{t('Add the first expense')}</Link>
            </p>
          </section>
        ))}

      <div className="home-cols">
        <AttentionPanel items={attention} />
        {admin !== null && <RecentChanges />}

        {showMine && myTotal > 0 && (
          <section className="home-card" aria-labelledby="home-recent">
            <div className="home-card-head">
              <h2 id="home-recent">{t('Latest')}</h2>
            </div>
            <div className="table-wrap" role="region" aria-label={t('My latest expenses')}>
              <table className="data table-cards">
                <thead>
                  <tr>
                    <th scope="col">{t('Date')}</th>
                    <th scope="col">{t('Vendor')}</th>
                    <th scope="col" className="num">
                      {t('Amount')}
                    </th>
                    <th scope="col">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentExpenses.map((d) => (
                    <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                      <td className="nowrap muted">{formatDate(d.expenseDate)}</td>
                      <td className="card-main">
                        {/* The link is for the keyboard and screen readers; a click on the row works only with a mouse */}
                        <Link to={`/expenses/${d.id}`} state={cameFrom(location)} aria-label={t('Expense #{{id}}, {{vendorName}}', { id: d.id, vendorName: d.vendorName })}>
                          {d.vendorName}
                        </Link>
                        <span className="card-sub">{formatDate(d.expenseDate)}</span>
                      </td>
                      <td className="num card-value">{formatMoney(d.amount)}</td>
                      <td className="card-side">
                        <StatusBadge status={d.status} />
                      </td>
                    </ClickableRow>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="home-card-foot">
              <Link to="/expenses">{t('All my expenses')}</Link>
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
