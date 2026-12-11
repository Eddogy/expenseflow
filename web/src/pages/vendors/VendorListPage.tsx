import { useQuery } from '@tanstack/react-query';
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
import { categoryLabels } from '../../lib/labels.ts';
import { DEFAULT_PAGE_SIZE, useCatalogList } from '../../lib/useCatalogList.ts';

// ============================================================================
// VendorListPage.tsx – „Pardavėjai“ (P13, naudojimo atvejis UC8; vaidmuo B1 – buhalteris keičia, A1 – tik žiūri).
// Pardavėjų žinynas: iš jo darbuotojai renkasi pardavėją naujoje išlaidoje. Čia – sąrašas su paieška, „Rodyti“
// ir puslapiavimu; paspaudus pavadinimą atsiveria peržiūra. „Naujas pardavėjas“ atidaro formą (VendorFormPage.tsx);
// mygtuką mato tik buhalteris.
// ============================================================================

// Ką paieška ieško: pavadinime, PVM kode, įmonės kode ir mieste (paieškos tekstas jau be diakritikų ir mažosiomis – fold)
const matches = (v: Vendor, text: string) =>
  [v.name, v.vatCode, v.companyCode, v.city].some((field) => fold(field).includes(text));

export function VendorListPage() {
  // Sąrašas – iš serverio (TanStack Query): po sukūrimo ar pakeitimo talpykla atnaujinama, todėl pakeitimai matosi iškart.
  // Kol duomenų nėra, sąrašas tuščias (query.data ?? []); įkėlimo ir klaidos būsenas rodome žemiau.
  const query = useQuery(vendorsQuery());
  const list = useCatalogList(query.data ?? [], matches);
  const canEdit = useRole() === 'Buhalteris'; // administratorius pardavėjus tik peržiūri (P13)

  return (
    <>
      <PageHeader
        title="Pardavėjai"
        subtitle={list.total === list.all ? `Iš viso ${list.all}` : `Iš viso ${list.all}, rodoma ${list.total}`} /* „rodoma“ – tik filtruojant */
        actions={
          canEdit && (
            <Link to="/vendors/new" className="btn btn-primary">
              <Icon name="plus" /> Naujas pardavėjas
            </Link>
          )
        }
      />


      <CatalogFilters
        search={list.search}
        show={list.show}
        placeholder="Pavadinimas, PVM kodas, įmonės kodas arba miestas"
        onSearch={list.setSearch}
        onShow={list.setShow}
      />

      {query.isPending && <Loading />}
      {query.isError && <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />}

      {query.isSuccess && (list.total === 0 ? (
        <Empty>Pagal pasirinktus filtrus pardavėjų nerasta. Pakeiskite paiešką arba „Rodyti“.</Empty>
      ) : (
        <>
          <div className="table-wrap" role="region" aria-label="Pardavėjų lentelė">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">Pavadinimas</th>
                  <th scope="col">PVM kodas</th>
                  <th scope="col">Įmonės kodas</th>
                  <th scope="col">Miestas</th>
                  <th scope="col">Kategorija</th>
                  <th scope="col" className="num">
                    Išlaidų sk.
                  </th>
                  <th scope="col">Būsena</th>
                </tr>
              </thead>
              <tbody>
                {list.visible.map((v) => (
                  <ClickableRow key={v.id} to={`/vendors/${v.id}`}>
                    <td>
                      <Link to={`/vendors/${v.id}`} className="id-link">
                        {v.name}
                      </Link>
                    </td>
                    <td className="mono" data-copy>{v.vatCode}</td>
                    <td className="mono" data-copy>{v.companyCode}</td>
                    <td>{v.city}</td>
                    <td>{categoryLabels[v.category]}</td>
                    <td className="num">{v.expenseCount}</td>
                    <td>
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
