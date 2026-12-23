import { useTranslation } from 'react-i18next';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useRole } from '../../auth/useAuth.ts';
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
  // The administrator does not open other people's expenses, so the rows have no links
  const canOpen = useRole() === 'Accountant';
  const Row = canOpen ? ClickableRow : PlainRow;

  return (
    <div className="table-wrap" role="region" aria-label={t('Table of all expenses')}>
      <table className="data table-cards">
        <thead>
          <tr>
            <th scope="col">{t('No.')}</th>
            <SortableTh label={t('Date')} direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            <SortableTh label={t('Employee')} direction={sortDirection(sort, 'employee')} onSort={() => onSort(nextSort(sort, 'employee'))} />
            <th scope="col" className="hide-sm">{t('Department')}</th>
            <th scope="col">{t('Vendor')}</th>
            <th scope="col">{t('Project')}</th>
            <th scope="col" className="hide-sm">{t('Category')}</th>
            <SortableTh label={t('Amount')} className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            <th scope="col" className="num hide-sm">
              {t('VAT')}
            </th>
            {showStatus && <th scope="col">{t('Status')}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <Row key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td data-label={t('No.')}>
                {canOpen ? (
                  <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link" aria-label={t('Expense #{{id}}', { id: e.id })}>
                  #{e.id}
                </Link>
                ) : (
                  <span>#{e.id}</span>
                )}
              </td>
              <td className="nowrap" data-label={t('Date')}>{formatDate(e.expenseDate)}</td>
              <td data-label={t('Employee')}>{e.employeeName}</td>
              <td className="hide-sm">{e.department}</td>
              <td data-label={t('Vendor')}>{e.vendorName}</td>
              <td className="nowrap" data-label={t('Project')}>{e.projectCode}</td>
              <td className="hide-sm">{categoryLabel(e.category)}</td>
              <td className="num" data-label={t('Amount')}>{formatMoney(e.amount)}</td>
              <td className="num hide-sm">{formatMoney(e.vatAmount)}</td>
              {showStatus && (
                <td data-label={t('Status')}>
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

/** A row without a link (for the administrator). Takes the same parameters as ClickableRow. */
function PlainRow({ children }: { to?: string; state?: unknown; children: ReactNode }) {
  return <tr>{children}</tr>;
}
