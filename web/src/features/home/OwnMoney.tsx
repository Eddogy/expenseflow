import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Dashboard } from '../../api/types.ts';
import { StatusMark } from '../../components/Badges.tsx';
import { formatMoney } from '../../lib/format.ts';
import { UsualWait } from './UsualWait.tsx';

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
  // Money goes back only for what a person paid; the list behind the line also has what the company's card paid for
  const onlyCard = (status: string) => of(status).count > 0 && of(status).sum === 0;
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
                  <StatusMark status={line.status} />
                  <span>{line.status === 'Paid' && onlyCard('Paid') ? t('Paid') : line.label}</span>
                  <span className="muted">{of(line.status).count}</span>
                  {onlyCard(line.status) ? <span className="ledger-note">{t("Company's bank card")}</span> : <b>{formatMoney(of(line.status).sum)}</b>}
                </Link>
              </li>
            ))}
        </ul>
      </div>
      <UsualWait of="own" />
      <p className="home-more">
        <Link to="/expenses">{t('All my expenses')}</Link>
      </p>
    </section>
  );
}
