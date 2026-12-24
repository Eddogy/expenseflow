import { useTranslation } from 'react-i18next';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Link, useLocation } from 'react-router';
import { SortableTh } from '../../components/SortableTh.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { CategoryIcon } from '../../components/CategoryIcon.tsx';
import { Empty } from '../../components/Feedback.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { lacksDocument } from '../../lib/documents.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabel } from '../../lib/labels.ts';
import type { ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { nextSort, sortDirection, type ExpenseSort } from './filterExpenses.ts';

// The table of expenses for "My expenses" and "My data": takes a ready list and draws it.
/** The fields the table draws (so it fits both full and short list rows). */
export interface ExpenseTableRow {
  id: number;
  expenseDate: string;
  vendorName: string;
  projectCode: string;
  category: ExpenseCategory;
  amount: number;
  vatAmount: number;
  receiptCount: number;
  waitsForAnswer: boolean;
  status: ExpenseStatus;
}

interface ExpenseTableProps {
  items: readonly ExpenseTableRow[];
  empty?: string; // the text when there are no expenses
  sort?: ExpenseSort;
  onSort?: (sort: ExpenseSort) => void;
  showStatus?: boolean; // false – when the status is already chosen in a tab (every row would have the same word)
}

export function ExpenseTable({ items, empty, sort, onSort, showStatus = true }: ExpenseTableProps) {
  const { t } = useTranslation();
  // The current address with its filters, so that the expense page knows where to return
  const location = useLocation();

  if (items.length === 0) return <Empty>{empty}</Empty>;

  return (
    // On a phone every row becomes a card of two lines: only the cells with a card-* class are shown (styles/tables.css)
    <div className="table-wrap" role="region" aria-label={t('Expense table')}>
      <table className="data table-cards">
        <thead>
          <tr>
            <th scope="col">{t('No.')}</th>
            {sort && onSort ? (
              <SortableTh label={t('Date')} direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            ) : (
              <th scope="col">{t('Date')}</th>
            )}
            <th scope="col">{t('Vendor')}</th>
            <th scope="col">{t('Project')}</th>
            <th scope="col">{t('Category')}</th>
            {sort && onSort ? (
              <SortableTh label={t('Amount')} className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            ) : (
              <th scope="col" className="num">
                {t('Amount')}
              </th>
            )}
            <th scope="col" className="num">
              {t('VAT')}
            </th>
            {showStatus && <th scope="col">{t('Status')}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <ClickableRow key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td className="card-icon">
                <CategoryIcon category={e.category} />
                {/* A screen reader hears "Expense #71", not only "#71" */}
                <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: e.id })}>
                  #{e.id}
                </Link>
              </td>
              <td className="nowrap">{formatDate(e.expenseDate)}</td>
              <td className="card-main">
                {e.vendorName}
                <span className="card-sub"><span className="nowrap">{formatDate(e.expenseDate)}</span> · #{e.id}</span>
                {/* Shown only when the document is missing */}
                {lacksDocument(e) && <span className="cell-sub text-danger">{t('no document')}</span>}
                {e.waitsForAnswer && <span className="cell-sub">{t('your manager asks')}</span>}
              </td>
              <td className="nowrap">{e.projectCode}</td>
              <td>{categoryLabel(e.category)}</td>
              <td className="num card-value">{formatMoney(e.amount)}</td>
              <td className="num">{formatMoney(e.vatAmount)}</td>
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
