import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Link, useLocation } from 'react-router';
import { SortableTh } from '../../components/SortableTh.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty } from '../../components/Feedback.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabels } from '../../lib/labels.ts';
import type { ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { nextSort, sortDirection, type ExpenseSort } from './filterExpenses.ts';

// Išlaidų lentelė „Mano išlaidoms“ ir „Mano duomenims“: gauna paruoštą sąrašą ir jį nupiešia.
/** Laukai, kuriuos lentelė nupiešia (todėl ji tinka ir pilnoms, ir trumpoms sąrašo eilutėms). */
export interface ExpenseTableRow {
  id: number;
  expenseDate: string;
  vendorName: string;
  projectCode: string;
  category: ExpenseCategory;
  amount: number;
  vatAmount: number;
  receiptCount: number;
  status: ExpenseStatus;
}

interface ExpenseTableProps {
  items: readonly ExpenseTableRow[];
  empty: string;
  sort?: ExpenseSort;
  onSort?: (sort: ExpenseSort) => void;
  showStatus?: boolean; // false – kai būsena jau pasirinkta skirtuke (visose eilutėse būtų tas pats žodis)
}

export function ExpenseTable({ items, empty, sort, onSort, showStatus = true }: ExpenseTableProps) {
  // Dabartinis adresas su filtrais – kad iš išlaidos būtų kur grįžti
  const location = useLocation();

  if (items.length === 0) return <Empty>{empty}</Empty>;

  return (
    // Telefone lentelė virsta kortelėmis (data-label), mažiau svarbūs stulpeliai slepiami
    <div className="table-wrap" role="region" aria-label="Išlaidų lentelė">
      <table className="data table-cards">
        <thead>
          <tr>
            <th scope="col">Nr.</th>
            {sort && onSort ? (
              <SortableTh label="Data" direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            ) : (
              <th scope="col">Data</th>
            )}
            <th scope="col">Pardavėjas</th>
            <th scope="col" className="hide-sm">Projektas</th>
            <th scope="col" className="hide-sm">Kategorija</th>
            {sort && onSort ? (
              <SortableTh label="Suma" className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            ) : (
              <th scope="col" className="num">
                Suma
              </th>
            )}
            <th scope="col" className="num hide-sm">
              PVM
            </th>
            {showStatus && <th scope="col">Būsena</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <ClickableRow key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td data-label="Nr.">
                {/* Skaitytuvui – „Išlaida #71“, ne vien „#71“ */}
                <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${e.id}`}>
                  #{e.id}
                </Link>
              </td>
              <td className="nowrap" data-label="Data">{formatDate(e.expenseDate)}</td>
              <td data-label="Pardavėjas">
                {e.vendorName}
                {/* Rodoma tik kai dokumento trūksta */}
                {e.receiptCount === 0 && <span className="cell-sub text-danger">be dokumento</span>}
              </td>
              <td className="nowrap hide-sm">{e.projectCode}</td>
              <td className="hide-sm">{categoryLabels[e.category]}</td>
              <td className="num" data-label="Suma">{formatMoney(e.amount)}</td>
              <td className="num hide-sm">{formatMoney(e.vatAmount)}</td>
              {showStatus && (
                <td data-label="Būsena">
                  <StatusBadge status={e.status} />
                </td>
              )}
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
