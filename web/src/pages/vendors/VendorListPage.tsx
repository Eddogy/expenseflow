import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { vendorsQuery } from '../../api/queries.ts';
import type { Vendor } from '../../api/types.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { fold } from '../../lib/text.ts';
import { Link } from 'react-router';
import { ActiveBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { CatalogFilters } from '../../features/catalog/CatalogFilters.tsx';
import { useRole } from '../../auth/useAuth.ts';
import { categoryLabel } from '../../lib/labels.ts';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// The list of vendors with a search and pages; only the accountant creates and changes them.

// Searched in: name, VAT code, company code and city
const matches = (v: Vendor, text: string) =>
  [v.name, v.vatCode, v.companyCode, v.city].some((field) => fold(field).includes(text));

export function VendorListPage() {
  const { t } = useTranslation();
  const query = useQuery(vendorsQuery());
  const list = useCatalogList(query.data ?? [], matches);
  const canEdit = useRole() === 'Accountant'; // the administrator can only look at vendors

  return (
    <>
      <PageHeader
        title={t('Vendors')}
        subtitle={list.total === list.all ? t('{{all}} in total', { all: list.all }) : t('{{all}} in total, {{total}} shown', { all: list.all, total: list.total })} /* "shown" only when filtering */
        actions={
          canEdit && (
            <Link to="/vendors/new" className="button button-main">
              <Icon name="plus" /> {t('New vendor')}
            </Link>
          )
        }
      />


      <CatalogFilters
        search={list.search}
        show={list.show}
        placeholder={t('Name, VAT number, company code or city')}
        onSearch={list.setSearch}
        onShow={list.setShow}
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty kind="search">{t('No vendors match. Change the search or "Show".')}</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label={t('Vendor table')}>
            <table className="data table-cards">
              <thead>
                <tr>
                  <th scope="col">{t('Name')}</th>
                  <th scope="col">{t('VAT no.')}</th>
                  <th scope="col">{t('Company code')}</th>
                  <th scope="col">{t('City')}</th>
                  <th scope="col">{t('Category')}</th>
                  <th scope="col" className="num">
                    {t('Expenses, count')}
                  </th>
                  <th scope="col">{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((v) => (
                  <ClickableRow key={v.id} to={`/vendors/${v.id}`}>
                    <td className="card-main">
                      <Link to={`/vendors/${v.id}`} className="id-link">
                        {v.name}
                      </Link>
                      <span className="card-sub">{v.city} · {categoryLabel(v.category)}</span>
                    </td>
                    <td className="mono" data-copy>{v.vatCode}</td>
                    <td className="mono" data-copy>{v.companyCode}</td>
                    <td>{v.city}</td>
                    <td>{categoryLabel(v.category)}</td>
                    <td className="num">{v.expenseCount}</td>
                    <td className="card-side">
                      <ActiveBadge active={v.isActive} />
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
