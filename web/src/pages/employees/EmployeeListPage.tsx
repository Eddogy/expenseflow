import { useQuery } from '@tanstack/react-query';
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

// ============================================================================
// EmployeeListPage.tsx – „Darbuotojai“ (P16, naudojimo atvejis UC11; vaidmuo A1 – administratorius). Įmonės
// darbuotojų sąrašas su vadovu (kas ką tvirtina – R2). Darbuotojas, turintis išlaidų, netrinamas, tik deaktyvuojamas
// (R16). IBAN čia nerodomas (asmens duomuo) – jis matomas tik peržiūros puslapyje.
// ============================================================================

const matches = (e: Employee, text: string) =>
  [`${e.firstName} ${e.lastName}`, e.email, e.department, e.position].some((field) => fold(field).includes(text));

export function EmployeeListPage() {
  // Darbuotojai – iš serverio (TanStack Query); kol duomenų nėra, sąrašas tuščias, o įkėlimo ir klaidos būsenas rodome žemiau
  const query = useQuery(employeesQuery());
  const list = useCatalogList(query.data ?? [], matches);

  return (
    <>
      <PageHeader
        title="Darbuotojai"
        subtitle={list.total === list.all ? `Iš viso ${list.all}` : `Iš viso ${list.all}, rodoma ${list.total}`} /* „rodoma“ – tik filtruojant */
        actions={
          <Link to="/employees/new" className="btn btn-primary">
            <Icon name="plus" /> Naujas darbuotojas
          </Link>
        }
      />


      <CatalogFilters
        search={list.search}
        show={list.show}
        placeholder="Vardas, el. paštas, skyrius arba pareigos"
        onSearch={list.setSearch}
        onShow={list.setShow}
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty>Pagal pasirinktus filtrus darbuotojų nerasta. Pakeiskite paiešką arba „Rodyti“.</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label="Darbuotojų lentelė">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Vardas, pavardė</th>
                  <th scope="col">El. paštas</th>
                  <th scope="col">Telefonas</th>
                  <th scope="col">Pareigos</th>
                  <th scope="col">Skyrius</th>
                  <th scope="col">Vadovas</th>
                  <th scope="col">Būsena</th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((e) => (
                  <ClickableRow key={e.id} to={`/employees/${e.id}`}>
                    <td>
                      <Link to={`/employees/${e.id}`} className="id-link">
                        {e.firstName} {e.lastName}
                      </Link>
                    </td>
                    <td data-copy>{e.email}</td>
                    <td className="nowrap" data-copy>{e.phone}</td>
                    <td>{e.position}</td>
                    <td>{e.department}</td>
                    <td>{e.managerName ?? '–'}</td>
                    <td>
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
