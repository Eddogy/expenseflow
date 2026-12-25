import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { adminUsersQuery, employeesQuery } from '../../api/queries.ts';
import type { AdminUser, Employee } from '../../api/types.ts';
import { InactiveTag } from '../../components/Badges.tsx';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Email } from '../../components/Email.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { Initials } from '../../components/Initials.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { CatalogFilters } from '../../features/catalog/CatalogFilters.tsx';
import { accountOf, isWaiting, notJoined } from '../../features/employees/accounts.ts';
import { NewAccounts } from '../../features/employees/NewAccounts.tsx';
import { rightsLabel } from '../../features/employees/rights.ts';
import { fold } from '../../lib/text.ts';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// "People": everyone who works here, with their manager and rights. A row opens the person, and everything is changed there.

const matches = (e: Employee, text: string) =>
  [`${e.firstName} ${e.lastName}`, e.email, e.department, e.position].some((field) => fold(field).includes(text));

export function EmployeeListPage() {
  const { t } = useTranslation();
  const query = useQuery(employeesQuery());
  const accountsQuery = useQuery(adminUsersQuery());
  const list = useCatalogList(query.data ?? [], matches);
  const accounts = accountsQuery.data ?? [];
  const toInvite = notJoined(query.data ?? [], accounts).length;

  return (
    <>
      <PageHeader
        title={t('People')}
        subtitle={list.total === list.all ? t('{{all}} in total', { all: list.all }) : t('{{all}} in total, {{total}} shown', { all: list.all, total: list.total })}
        actions={
          <>
            <CatalogFilters search={list.search} show={list.show} placeholder={t('Name, email, department or position')} onSearch={list.setSearch} onShow={list.setShow} />
            <Link to="/employees/new" className="button button-main">
              <Icon name="plus" /> {t('New employee')}
            </Link>
          </>
        }
      />

      {(query.isPending || accountsQuery.isPending) && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}
      {accountsQuery.isError && <ErrorNotice error={accountsQuery.error} onRetry={() => void accountsQuery.refetch()} />}

      {query.isSuccess && accountsQuery.isSuccess && (
        <>
          <NewAccounts accounts={accounts.filter(isWaiting)} people={query.data} />
          {toInvite > 0 && (
            <p className="to-invite">
              {t('{{count}} people have not joined yet.', { count: toInvite })} <Link to="/employees/invitations">{t('Invite them')}</Link>
            </p>
          )}
          {list.total === 0 ? (
            <Empty kind="search">{t('Nobody matches. Change the search or "Show".')}</Empty>
          ) : (
            <>
              <div className="table-wrap" role="region" aria-label={t('Table of people')}>
                <table className="data table-cards">
                  <thead>
                    <tr>
                      <th scope="col">{t('Name and surname')}</th>
                      <th scope="col">{t('Position')}</th>
                      <th scope="col">{t('Department')}</th>
                      <th scope="col">{t('Email')}</th>
                      <th scope="col">{t('Manager')}</th>
                      <th scope="col">{t('Rights')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.visible.map((e) => (
                      <ClickableRow key={e.id} to={`/employees/${e.id}`}>
                        <td className="card-main">
                          <Initials name={`${e.firstName} ${e.lastName}`} />
                          <Link to={`/employees/${e.id}`} className="id-link">
                            {e.firstName} {e.lastName}
                          </Link>
                          <InactiveTag active={e.isActive} />
                          <span className="card-sub">{e.position} · {e.department}</span>
                        </td>
                        <td>{e.position}</td>
                        <td>{e.department}</td>
                        <td data-copy><Email address={e.email} /></td>
                        <td>{e.managerName ?? '–'}</td>
                        <td className="card-side">
                          <RightsCell person={e} account={accountOf(e, accounts)} />
                        </td>
                      </ClickableRow>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} defaultPageSize={DEFAULT_PAGE_SIZE} />
            </>
          )}
        </>
      )}
    </>
  );
}

/** Special rights are dark, "Employee" is pale: the eye finds at once who can do more. */
function RightsCell({ person, account }: { person: Employee; account: AdminUser | undefined }) {
  const { t } = useTranslation();
  if (!person.isActive) return <span className="muted">–</span>;
  if (account === undefined) return <span className="muted">{t('No account')}</span>;
  if (isWaiting(account)) return <span className="tag tag-pending">{t('Waiting for activation')}</span>;
  if (!account.hasJoined) return <span className="tag tag-pending">{t('Invited')}</span>;
  const special = account.roles.some((r) => r !== 'Employee');
  return (
    <>
      <span className={special ? undefined : 'muted'}>{rightsLabel(account.roles)}</span>
      {account.isLockedOut && <> <span className="tag tag-locked">{t('Locked')}</span></>}
    </>
  );
}
