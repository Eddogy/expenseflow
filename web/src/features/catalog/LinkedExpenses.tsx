import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { linkedExpensesQuery } from '../../api/queries.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabels } from '../../lib/labels.ts';

// ============================================================================
// LinkedExpenses.tsx – „Išlaidos“ lentelė pardavėjo ir projekto peržiūros puslapiuose: rodo naujausias
// išlaidas, susietas su tuo įrašu (tai ir yra ryšys tarp lentelių: Expenses → Vendors / Projects).
// Rodome tik 10 naujausių, kad puslapis liktų trumpas; pilnas sąrašas – „Visos išlaidos“. Išlaidas atsiunčia serveris
// (GET /api/v1/expenses/all su pardavėjo ar projekto filtru) – tai tikras ryšys tarp lentelių.
// ============================================================================
const LIMIT = 10;

// context – kurio įrašo puslapyje lentelė: to stulpelio nerodome (pardavėjo puslapyje stulpelis „Pardavėjas“ visur būtų
// tas pats), o jo vietoje rodome naudingą – pvz., projektą.
export function LinkedExpenses({ by, id, context }: { by: 'vendorId' | 'projectId'; id: number; context: 'vendor' | 'project' }) {
  const location = useLocation(); // išlaidos puslapis pagal tai žinos, kur grąžinti „← Atgal“ (lib/backTarget.ts)
  const query = useQuery(linkedExpensesQuery(by, id));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  const expenses = query.data.items;
  const total = query.data.totalCount;
  if (expenses.length === 0) return <Empty>Išlaidų dar nėra.</Empty>;
  const shown = expenses.slice(0, LIMIT);
  const showVendor = context !== 'vendor';
  const showProject = context !== 'project';

  return (
    <>
      <div className="table-wrap" role="region" aria-label="Susijusios išlaidos">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Nr.</th>
              <th scope="col">Data</th>
              <th scope="col">Darbuotojas</th>
              {showVendor && <th scope="col">Pardavėjas</th>}
              {showProject && <th scope="col">Projektas</th>}
              <th scope="col">Kategorija</th>
              <th scope="col" className="num">
                Suma
              </th>
              <th scope="col">Būsena</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => (
              <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                <td>
                  <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${d.id}`}>
                    #{d.id}
                  </Link>
                </td>
                <td className="nowrap">{formatDate(d.expenseDate)}</td>
                <td>{d.employeeName}</td>
                {showVendor && <td>{d.vendorName}</td>}
                {showProject && <td className="nowrap">{d.projectCode}</td>}
                <td>{categoryLabels[d.category]}</td>
                <td className="num">{formatMoney(d.amount)}</td>
                <td>
                  <StatusBadge status={d.status} />
                </td>
              </ClickableRow>
            ))}
          </tbody>
        </table>
      </div>
      {total > LIMIT && (
        <p className="field-hint">
          Rodoma {LIMIT} naujausių iš {total} išlaidų.
        </p>
      )}
    </>
  );
}
