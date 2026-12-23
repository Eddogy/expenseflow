import { useTranslation } from 'react-i18next';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Link, useLocation } from 'react-router';
import { SortableTh } from '../../components/SortableTh.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabel } from '../../lib/labels.ts';
import type { AllExpenseRow } from '../../api/types.ts';
import { nextSort, sortDirection, type ExpenseSort } from './filterExpenses.ts';

// The wide table of all expenses: each row comes from four tables (expenses, employees, vendors, projects).
// showStatus = false – when the status is already chosen in a tab.
export function AllExpensesTable({ items, sort, onSort, showStatus = true }: { items: readonly AllExpenseRow[]; sort: ExpenseSort; onSort: (sort: ExpenseSort) => void; showStatus?: boolean }) {
  const { t } = useTranslation();
  // The current address, so that the expense page knows where to return
  const location = useLocation();

  return (
    <div className="table-wrap" role="region" aria-label={t('Table of all expenses')}>
      <table className="data table-cards">
        <thead>
          <tr>
            <th scope="col">{t('No.')}</th>
            <SortableTh label={t('Date')} direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            <SortableTh label={t('Employee')} direction={sortDirection(sort, 'employee')} onSort={() => onSort(nextSort(sort, 'employee'))} />
            <th scope="col" className="col-from-xl">{t('Department')}</th>
            <th scope="col">{t('Vendor')}</th>
            <th scope="col">{t('Project')}</th>
            <th scope="col">{t('Category')}</th>
            <SortableTh label={t('Amount')} className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            <th scope="col" className="num col-from-xl">
              {t('VAT')}
            </th>
            {showStatus && <th scope="col">{t('Status')}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <ClickableRow key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td>
                <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: e.id })}>
                  #{e.id}
                </Link>
              </td>
              <td className="nowrap">{formatDate(e.expenseDate)}</td>
              <td className="card-main">
                {e.employeeName}
                <span className="card-sub"><span className="nowrap">{formatDate(e.expenseDate)}</span> · {e.vendorName}</span>
              </td>
              <td className="col-from-xl">{e.department}</td>
              <td>{e.vendorName}</td>
              <td className="nowrap">{e.projectCode}</td>
              <td>{categoryLabel(e.category)}</td>
              <td className="num card-value">{formatMoney(e.amount)}</td>
              <td className="num col-from-xl">{formatMoney(e.vatAmount)}</td>
              {showStatus && (
                <td className="card-side">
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
