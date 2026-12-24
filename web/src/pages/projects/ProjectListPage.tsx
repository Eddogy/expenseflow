import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { projectsQuery } from '../../api/queries.ts';
import type { Project } from '../../api/types.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { fold } from '../../lib/text.ts';
import { Link } from 'react-router';
import { InactiveTag } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { CatalogFilters } from '../../features/catalog/CatalogFilters.tsx';
import { CatalogTabs } from '../../features/catalog/CatalogTabs.tsx';
import { BudgetLeft } from '../../features/projects/BudgetLeft.tsx';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// Projects with a budget bar (approved and paid expenses / budget).

const matches = (p: Project, text: string) =>
  [p.code, p.name, p.clientName, p.managerName ?? ''].some((field) => fold(field).includes(text));

export function ProjectListPage() {
  const { t } = useTranslation();
  // The projects come from the server (TanStack Query); the database calculates the used part of the budget
  const query = useQuery(projectsQuery());
  const list = useCatalogList(query.data ?? [], matches);

  return (
    <>
      <PageHeader
        title={t('Lists')}
        docTitle={t('Projects')}
        subtitle={list.total === list.all ? t('{{all}} in total', { all: list.all }) : t('{{all}} in total, {{total}} shown', { all: list.all, total: list.total })}
        actions={
          <>
            <CatalogFilters search={list.search} show={list.show} placeholder={t('Code, name, client or manager')} onSearch={list.setSearch} onShow={list.setShow} />
            <Link to="/projects/new" className="button button-main">
              <Icon name="plus" /> {t('New project')}
            </Link>
          </>
        }
      />

      <CatalogTabs />
      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty kind="search">{t('No projects match. Change the search or "Show".')}</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label={t('Project table')}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col">{t('Code')}</th>
                  <th scope="col">{t('Client')}</th>
                  <th scope="col">{t('Manager')}</th>
                  <th scope="col">{t('Period')}</th>
                  <th scope="col" className="num">
                    {t('Budget')}
                  </th>
                  <th scope="col" className="num">
                    {t('Used')}
                  </th>
                  <th scope="col" className="num">
                    {t('Left')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((p) => (
                  <ClickableRow key={p.id} to={`/projects/${p.id}`}>
                    <td className="nowrap card-main">
                      <Link to={`/projects/${p.id}`} className="id-link">
                        {p.code}
                      </Link>
                      <InactiveTag active={p.isActive} />
                      <span className="card-sub">{p.clientName}</span>
                    </td>
                    <td>{p.clientName}</td>
                    <td>{p.managerName ?? '–'}</td>
                    <td>
                      <span className="nowrap">{formatDate(p.startDate)} –</span> <span className="nowrap">{p.endDate ? formatDate(p.endDate) : '…'}</span>
                    </td>
                    <td className="num card-value">{p.budgetLimit === 0 ? t('No limit') : formatMoney(p.budgetLimit)}</td>
                    <td className="num">{formatMoney(p.budgetUsed)}</td>
                    <td className="num card-side">
                      <span className="card-only">{t('Left')} </span>
                      <BudgetLeft used={p.budgetUsed} limit={p.budgetLimit} />
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} defaultPageSize={DEFAULT_PAGE_SIZE} />
        </>
      ))}
    </>
  );
}
