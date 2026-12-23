import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { employeesQuery } from '../../api/queries.ts';
import type { Employee } from '../../api/types.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { fold } from '../../lib/text.ts';
import { Link } from 'react-router';
import { ActiveBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { CatalogFilters } from '../../features/catalog/CatalogFilters.tsx';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// Employees with their managers. A person with expenses cannot be deleted, only made inactive; the IBAN is only on the employee's page.

const matches = (e: Employee, text: string) =>
  [`${e.firstName} ${e.lastName}`, e.email, e.department, e.position].some((field) => fold(field).includes(text));

export function EmployeeListPage() {
  const { t } = useTranslation();
  const query = useQuery(employeesQuery());
  const list = useCatalogList(query.data ?? [], matches);

  return (
    <>
      <PageHeader
        title={t('Employees')}
        subtitle={list.total === list.all ? t('{{all}} in total', { all: list.all }) : t('{{all}} in total, {{total}} shown', { all: list.all, total: list.total })} /* "shown" only when filtering */
        actions={
          <Link to="/employees/new" className="button button-main">
            <Icon name="plus" /> {t('New employee')}
          </Link>
        }
      />


      <CatalogFilters
        search={list.search}
        show={list.show}
        placeholder={t('Name, email, department or position')}
        onSearch={list.setSearch}
        onShow={list.setShow}
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty kind="search">{t('No employees match. Change the search or "Show".')}</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label={t('Employee table')}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col">{t('Name and surname')}</th>
                  <th scope="col">{t('Email')}</th>
                  <th scope="col">{t('Phone')}</th>
                  <th scope="col">{t('Position')}</th>
                  <th scope="col">{t('Department')}</th>
                  <th scope="col">{t('Manager')}</th>
                  <th scope="col">{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((e) => (
                  <ClickableRow key={e.id} to={`/employees/${e.id}`}>
                    <td className="card-main">
                      <Link to={`/employees/${e.id}`} className="id-link">
                        {e.firstName} {e.lastName}
                      </Link>
                      <span className="card-sub">{e.position} · {e.department}</span>
                    </td>
                    <td data-copy>{e.email}</td>
                    <td className="nowrap" data-copy>{e.phone}</td>
                    <td>{e.position}</td>
                    <td>{e.department}</td>
                    <td>{e.managerName ?? '–'}</td>
                    <td className="card-side">
                      <ActiveBadge active={e.isActive} />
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
