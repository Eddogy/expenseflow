import { ClickableRow } from '../../components/ClickableRow.tsx';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useRole } from '../../auth/useAuth.ts';
import { SortableTh } from '../../components/SortableTh.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabels } from '../../lib/labels.ts';
import type { AllExpenseRow } from '../../api/types.ts';
import { nextSort, sortDirection, type ExpenseSort } from './filterExpenses.ts';

// ============================================================================
// AllExpensesTable.tsx – PLATI išlaidų lentelė puslapiui „Visos išlaidos“ (P11). Nuo ExpenseTable (P4) skiriasi tuo,
// kad rodo ir DARBUOTOJĄ bei SKYRIŲ – čia matosi „JOIN“: kiekviena eilutė sudaryta iš keturių lentelių duomenų:
//   Expenses (suma, data, būsena) + Employees (darbuotojas, skyrius) + Vendors (pardavėjas) + Projects (projekto kodas).
// ============================================================================
// Paspaudus „Data“, „Darbuotojas“ ar „Suma“ lentelė rikiuojama (sort – dabartinis rikiavimas, onSort – pranešimas puslapiui).
// showStatus = false – būsena jau pasirinkta skirtuke, todėl stulpelis „Būsena“ visose eilutėse kartotų tą patį žodį.
export function AllExpensesTable({ items, sort, onSort, showStatus = true }: { items: readonly AllExpenseRow[]; sort: ExpenseSort; onSort: (sort: ExpenseSort) => void; showStatus?: boolean }) {
  // Dabartinis adresas (su filtrais ir puslapiu): išlaidos puslapis pagal jį sugrąžins tiksliai čia (lib/backTarget.ts)
  const location = useLocation();
  // Administratorius svetimų išlaidų neatidaro (serveris atsakytų „nerasta“), todėl jam eilutės nėra nuorodos
  const canOpen = useRole() === 'Buhalteris';
  const Row = canOpen ? ClickableRow : PlainRow;

  return (
    <div className="table-wrap" role="region" aria-label="Visų išlaidų lentelė">
      <table className="data table-cards">
        <thead>
          <tr>
            <th scope="col">Nr.</th>
            <SortableTh label="Data" direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            <SortableTh label="Darbuotojas" direction={sortDirection(sort, 'employee')} onSort={() => onSort(nextSort(sort, 'employee'))} />
            <th scope="col" className="hide-sm">Skyrius</th>
            <th scope="col">Pardavėjas</th>
            <th scope="col">Projektas</th>
            <th scope="col" className="hide-sm">Kategorija</th>
            <SortableTh label="Suma" className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            <th scope="col" className="num hide-sm">
              PVM
            </th>
            {showStatus && <th scope="col">Būsena</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <Row key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td data-label="Nr.">
                {canOpen ? (
                  <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${e.id}`}>
                  #{e.id}
                </Link>
                ) : (
                  <span>#{e.id}</span>
                )}
              </td>
              <td className="nowrap" data-label="Data">{formatDate(e.expenseDate)}</td>
              <td data-label="Darbuotojas">{e.employeeName}</td>
              <td className="hide-sm">{e.department}</td>
              <td data-label="Pardavėjas">{e.vendorName}</td>
              <td className="nowrap" data-label="Projektas">{e.projectCode}</td>
              <td className="hide-sm">{categoryLabels[e.category]}</td>
              <td className="num" data-label="Suma">{formatMoney(e.amount)}</td>
              <td className="num hide-sm">{formatMoney(e.vatAmount)}</td>
              {showStatus && (
                <td data-label="Būsena">
                  <StatusBadge status={e.status} />
                </td>
              )}
            </Row>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Eilutė be nuorodos (administratoriui). Priima tuos pačius parametrus kaip ClickableRow. */
function PlainRow({ children }: { to?: string; state?: unknown; children: ReactNode }) {
  return <tr>{children}</tr>;
}
