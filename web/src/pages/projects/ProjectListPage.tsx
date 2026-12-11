import { useQuery } from '@tanstack/react-query';
import { projectsQuery } from '../../api/queries.ts';
import type { Project } from '../../api/types.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { fold } from '../../lib/text.ts';
import { Link } from 'react-router';
import { ActiveBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { Icon } from '../../components/Icon.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { Pagination } from '../../components/Pagination.tsx';
import { CatalogFilters } from '../../features/catalog/CatalogFilters.tsx';
import { BudgetMeter } from '../../features/projects/BudgetMeter.tsx';
import { useRole } from '../../auth/useAuth.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// ============================================================================
// ProjectListPage.tsx – „Projektai“ (P14, naudojimo atvejis UC8; vaidmuo B1 – buhalteris keičia, A1 – tik žiūri).
// Kiekviena išlaida priskiriama projektui, o projektas turi biudžetą. Stulpelyje „Panaudota“ – biudžeto juosta
// (patvirtintos ir apmokėtos išlaidos / biudžetas, R6): vadovas ir buhalteris iš karto mato, kuris projektas arti ribos.
// ============================================================================

const matches = (p: Project, text: string) =>
  [p.code, p.name, p.clientName, p.managerName ?? ''].some((field) => fold(field).includes(text));

export function ProjectListPage() {
  // Projektai – iš serverio (TanStack Query); biudžeto panaudojimą (R6) skaičiuoja duomenų bazė
  const query = useQuery(projectsQuery());
  const list = useCatalogList(query.data ?? [], matches);
  const canEdit = useRole() === 'Buhalteris'; // administratorius projektus tik peržiūri (P14)

  return (
    <>
      <PageHeader
        title="Projektai"
        subtitle={list.total === list.all ? `Iš viso ${list.all}` : `Iš viso ${list.all}, rodoma ${list.total}`} /* „rodoma“ – tik filtruojant */
        actions={
          canEdit && (
            <Link to="/projects/new" className="btn btn-primary">
              <Icon name="plus" /> Naujas projektas
            </Link>
          )
        }
      />


      <CatalogFilters
        search={list.search}
        show={list.show}
        placeholder="Kodas, pavadinimas, klientas arba vadovas"
        onSearch={list.setSearch}
        onShow={list.setShow}
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty>Pagal pasirinktus filtrus projektų nerasta. Pakeiskite paiešką arba „Rodyti“.</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label="Projektų lentelė">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Kodas</th>
                  <th scope="col">Klientas</th>
                  <th scope="col">Vadovas</th>
                  <th scope="col">Laikotarpis</th>
                  <th scope="col" className="num">
                    Biudžetas
                  </th>
                  <th scope="col">Panaudota</th>
                  <th scope="col">Būsena</th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((p) => (
                  <ClickableRow key={p.id} to={`/projects/${p.id}`}>
                    <td className="nowrap">
                      <Link to={`/projects/${p.id}`} className="id-link">
                        {p.code}
                      </Link>
                    </td>
                    <td>{p.clientName}</td>
                    <td>{p.managerName ?? '–'}</td>
                    <td className="nowrap">
                      {formatDate(p.startDate)} – {p.endDate ? formatDate(p.endDate) : '…'}
                    </td>
                    <td className="num">{formatMoney(p.budgetLimit)}</td>
                    <td>
                      <BudgetMeter used={p.budgetUsed} limit={p.budgetLimit} />
                    </td>
                    <td>
                      <ActiveBadge active={p.isActive} />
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
