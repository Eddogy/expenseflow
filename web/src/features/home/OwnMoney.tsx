import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Dashboard } from '../../api/types.ts';
import { StatusIcon } from '../../components/StatusIcon.tsx';
import { formatMoney } from '../../lib/format.ts';

// Where one's own money is now: with the manager, with accounting, or already in the pocket. Each line opens those expenses.
export function OwnMoney({ totals }: { totals: Dashboard['myExpenses'] }) {
  const { t } = useTranslation();
  const lines = [
    { status: 'Rejected', label: t('To correct') },
    { status: 'Submitted', label: t('With your manager') },
    { status: 'Approved', label: t('With accounting') },
    { status: 'Paid', label: t('Paid to you') },
  ] as const;
  const of = (status: string) => totals.find((s) => s.status === status) ?? { count: 0, sum: 0 };
  return (
    <section aria-labelledby="home-own">
      <h2 id="home-own">{t('Your own expenses')}</h2>
      <div className="paper">
        <ul className="ledger">
          {lines
            .filter((line) => line.status !== 'Rejected' || of(line.status).count > 0) // nothing came back: the line would only worry
            .map((line) => (
              <li key={line.status}>
                <Link to={`/expenses?status=${line.status}`}>
                  <span className={`status-${line.status.toLowerCase()}`}>
                    <StatusIcon status={line.status} />
                  </span>
                  <span>{line.label}</span>
                  <span className="muted">{of(line.status).count}</span>
                  <b>{formatMoney(of(line.status).sum)}</b>
                </Link>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}
