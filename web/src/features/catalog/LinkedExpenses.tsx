import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { linkedExpensesQuery } from '../../api/queries.ts';
import { ClickableRow } from '../../components/ClickableRow.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty, ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabel } from '../../lib/labels.ts';

// The 10 latest expenses of a vendor or a project; the full list is in "All expenses".
const LIMIT = 10;

// context – this column is not shown (it would be the same everywhere), another one takes its place
export function LinkedExpenses({ by, id, context }: { by: 'vendorId' | 'projectId'; id: number; context: 'vendor' | 'project' }) {
  const { t } = useTranslation();
  const location = useLocation(); // the expense page will know where "← Back" leads (lib/backTarget.ts)
  const query = useQuery(linkedExpensesQuery(by, id));
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  const expenses = query.data.items;
  const total = query.data.totalCount;
  if (expenses.length === 0) return <Empty>{t('No expenses yet.')}</Empty>;
  const shown = expenses.slice(0, LIMIT);
  const showVendor = context !== 'vendor';
  const showProject = context !== 'project';

  return (
    <>
      <div className="table-wrap" role="region" aria-label={t('Related expenses')}>
        <table className="data table-cards">
          <thead>
            <tr>
              <th scope="col">{t('No.')}</th>
              <th scope="col">{t('Date')}</th>
              <th scope="col">{t('Employee')}</th>
              {showVendor && <th scope="col">{t('Vendor')}</th>}
              {showProject && <th scope="col">{t('Project')}</th>}
              <th scope="col">{t('Category')}</th>
              <th scope="col" className="num">
                {t('Amount')}
              </th>
              <th scope="col">{t('Status')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => (
              <ClickableRow key={d.id} to={`/expenses/${d.id}`} state={cameFrom(location)}>
                <td>
                  <Link to={`/expenses/${d.id}`} state={cameFrom(location)} className="id-link row-link" aria-label={t('Expense #{{id}}', { id: d.id })}>
                    #{d.id}
                  </Link>
                </td>
                <td className="nowrap">{formatDate(d.expenseDate)}</td>
                <td className="card-main">
                  {d.employeeName}
                  <span className="card-sub"><span className="nowrap">{formatDate(d.expenseDate)}</span> · {showVendor ? d.vendorName : d.projectCode}</span>
                </td>
                {showVendor && <td>{d.vendorName}</td>}
                {showProject && <td className="nowrap">{d.projectCode}</td>}
                <td>{categoryLabel(d.category)}</td>
                <td className="num card-value">{formatMoney(d.amount)}</td>
                <td className="card-side">
                  <StatusBadge status={d.status} />
                </td>
              </ClickableRow>
            ))}
          </tbody>
        </table>
      </div>
      {total > LIMIT && (
        <p className="field-hint">
          {t('Showing the {{limit}} latest of {{total}} expenses.', { limit: LIMIT, total })}
        </p>
      )}
    </>
  );
}
