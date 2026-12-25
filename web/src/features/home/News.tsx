import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Dashboard } from '../../api/types.ts';
import { StatusMark } from '../../components/Badges.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDay, formatMoney } from '../../lib/format.ts';

type NewsItem = Dashboard['news'][number];

// What others did with one's expenses: without it a person would have to open each of them to notice a question or a payment.
export function News({ items }: { items: readonly NewsItem[] }) {
  const { t } = useTranslation();
  const said = ({ kind, byName: name }: NewsItem) =>
    kind === 'Question' ? t('{{name}} asks', { name }) : kind === 'Approved' ? t('{{name}} approved', { name }) : kind === 'Rejected' ? t('{{name}} rejected', { name }) : t('{{name}} paid', { name });
  return (
    <section aria-labelledby="home-news">
      <h2 id="home-news">{t("What's new")}</h2>
      <div className="paper">
        <ul className="ledger ledger-news">
          {items.map((item) => (
            <li key={`${item.kind}-${item.expenseId}-${item.at}`}>
              <Link to={`/expenses/${item.expenseId}`}>
                {item.kind === 'Question' ? <Icon name="talk" /> : <StatusMark status={item.kind} />}
                <span>
                  {said(item)}
                  <small>{item.words ? t('{{title}}: "{{words}}"', { title: item.title, words: item.words }) : item.title}</small>
                </span>
                <span>
                  <b>{formatMoney(item.amount)}</b>
                  <small>{formatDay(item.at)}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
