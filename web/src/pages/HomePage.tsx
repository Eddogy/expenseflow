import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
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
import { cameFrom } from '../lib/backTarget.ts';
import { useFirstVisit } from '../lib/firstVisit.ts';
import { formatDate, formatMoney, formatNumber, plural } from '../lib/format.ts';
import { vocative } from '../lib/text.ts';

// P3: pradžia. Kiekvienam vaidmeniui jo dalį paruošia serveris (kitos – null), čia tik rodoma.

const expenseForms = ['išlaida', 'išlaidos', 'išlaidų'] as const;

export function HomePage() {
  const query = useQuery(dashboardQuery());
  if (query.isPending) return <><PageHeader title="Pradžia" /><Loading /></>;
  if (query.isError) return <><PageHeader title="Pradžia" /><ErrorNotice error={query.error} onRetry={() => void query.refetch()} /></>;
  return <HomeView dashboard={query.data} />;
}

/** Svarbiausias sakinys antraštėje – pagal aukščiausią vaidmenį. */
function headline(d: Dashboard): ReactNode {
  if (d.manager) return <>Jūsų sprendimo laukia <b>{plural(d.manager.pendingApprovals, expenseForms)}</b>{d.manager.withWarnings > 0 && `, ${d.manager.withWarnings} – su įspėjimais`}.</>;
  if (d.accountant) return <>Apmokėjimo laukia <b>{plural(d.accountant.awaitingCount, expenseForms)}</b> už <b>{formatMoney(d.accountant.awaitingAmount)}</b>.</>;
  if (d.admin) return d.admin.pendingAccounts > 0 ? <>Aktyvavimo laukia <b>{plural(d.admin.pendingAccounts, ['paskyra', 'paskyros', 'paskyrų'])}</b>.</> : 'Naujų paskyrų aktyvuoti nereikia.';
  // Darbuotojui – kiek dar grąžins; kiek laukia jo veiksmo, jau sako kortelė „Reikia jūsų dėmesio“
  const owed = d.myExpenses.filter((s) => s.status === 'Pateikta' || s.status === 'Patvirtinta').reduce((sum, s) => sum + s.sum, 0);
  return owed > 0 ? <>Įmonė jums dar grąžins <b>{formatMoney(owed)}</b>.</> : 'Visos jūsų išlaidos apmokėtos.';
}

/** Vienas veiksmas antraštėje – pagal tą patį vaidmenį kaip sakinys. */
function headerAction(d: Dashboard): ReactNode {
  if (d.manager && d.manager.pendingApprovals > 0) return <Link to="/approvals" className="btn btn-primary">Atidaryti eilę</Link>;
  if (d.accountant && d.accountant.awaitingCount > 0) return <Link to="/payments" className="btn btn-primary">Apmokėti</Link>;
  if (d.admin && d.admin.pendingAccounts > 0) return <Link to="/admin/users" className="btn btn-primary">Aktyvuoti paskyras</Link>;
  return null;
}

function HomeView({ dashboard }: { dashboard: Dashboard }) {
  const location = useLocation(); // išlaidos puslapis pagal tai žinos, kur grąžinti „← Atgal“
  const animate = useFirstVisit('home'); // įėjimo animacijos – tik pirmą kartą per apsilankymą
  const { manager, accountant, admin, attention, myExpenses, recentExpenses } = dashboard;
  const myTotal = myExpenses.reduce((sum, s) => sum + s.count, 0);
  // Administratorius išlaidų neteikia – jam „Mano išlaidų“ be įrašų nerodome
  const showMine = admin === null || myTotal > 0;

  return (
    <div className={animate ? 'home is-first' : 'home'}>
      {/* Sakinys viename <span>: paantraštė išdėsto vaikus su tarpais, o sakinys turi likti vientisas */}
      <PageHeader title={`Labas, ${vocative(dashboard.displayName)}`} docTitle="Pradžia" subtitle={<span>{headline(dashboard)}</span>} actions={headerAction(dashboard)} background={<FlowBackground />} />

      {/* Kiek laukia, jau pasakyta antraštėje, todėl čia tik diagrama arba sistemos skaičiai */}
      {manager !== null && (
        <section className="home-part" aria-label="Skyriaus išlaidos">
          {/* Tik tiesioginių pavaldinių išlaidos, kaip „Skyriaus suvestinėje“ */}
          <MonthlyChart title="Skyriaus išlaidos per 6 mėnesius" data={manager.months} embedded />
        </section>
      )}

      {accountant !== null && (
        <section className="home-part" aria-label="Įmonės išlaidos">
          <MonthlyChart title="Įmonės išlaidos per 6 mėnesius" data={accountant.months} embedded />
        </section>
      )}

      {admin !== null && (
        <section className="home-part" aria-label="Sistema">
          <dl className="facts-list">
            <div>
              <dt>Aktyvūs darbuotojai</dt>
              <dd>
                <Link to="/employees">{formatNumber(admin.activeEmployees)}</Link> <span className="muted">iš {formatNumber(admin.totalEmployees)}</span>
              </dd>
            </div>
            <div>
              <dt>Aktyvūs projektai</dt>
              <dd>
                <Link to="/projects">{formatNumber(admin.activeProjects)}</Link> <span className="muted">iš {formatNumber(admin.totalProjects)}</span>
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Be išlaidų – kvietimas pridėti, nes tuščia juosta nieko nepasakytų */}
      {showMine &&
        (myTotal > 0 ? (
          <MoneyFlow totals={myExpenses} animate={animate} />
        ) : (
          <section className="home-part" aria-labelledby="home-mine">
            <div className="home-card-head">
              <h2 id="home-mine">Mano išlaidos</h2>
            </div>
            <p className="home-empty">
              Savo išlaidų dar neturite. <Link to="/expenses/new">Pridėti pirmąją išlaidą</Link>
            </p>
          </section>
        ))}

      <div className="home-cols">
        <AttentionPanel items={attention} />

        {showMine && myTotal > 0 && (
          <section className="home-card" aria-labelledby="home-recent">
            <div className="home-card-head">
              <h2 id="home-recent">Naujausios</h2>
            </div>
            <div className="table-wrap" role="region" aria-label="Naujausios mano išlaidos">
              <table className="data table-cards">
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Pardavėjas</th>
                    <th scope="col" className="num">
                      Suma
                    </th>
                    <th scope="col">Būsena</th>
                  </tr>
                </thead>
                <tbody>
                  {recentExpenses.map((d) => (
                    <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                      <td className="nowrap muted" data-label="Data">{formatDate(d.expenseDate)}</td>
                      <td data-label="Pardavėjas">
                        {/* Nuoroda – klaviatūrai ir skaitytuvui; eilutės paspaudimas veikia tik pele */}
                        <Link to={`/expenses/${d.id}`} state={cameFrom(location)} aria-label={`Išlaida #${d.id}, ${d.vendorName}`}>
                          {d.vendorName}
                        </Link>
                      </td>
                      <td className="num" data-label="Suma">{formatMoney(d.amount)}</td>
                      <td data-label="Būsena">
                        <StatusBadge status={d.status} />
                      </td>
                    </ClickableRow>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="home-card-foot">
              <Link to="/expenses">Visos mano išlaidos</Link>
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
