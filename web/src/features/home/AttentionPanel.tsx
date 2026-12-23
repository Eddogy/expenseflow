import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import type { AttentionItem } from '../../api/types.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatMoney } from '../../lib/format.ts';

// "Needs your attention": items waiting for this person's action; the server makes the list.

const LIMIT = 5; // home must stay short, the full lists are on their own pages

// The action depends on the kind of the item (p – pay, f – correct), not on the address
function actionFor(item: AttentionItem): string {
  if (item.key.startsWith('p')) return t('Pay');
  if (item.key.startsWith('f')) return t('Edit');
  const to = item.to;
  if (to.startsWith('/approvals')) return t('Decide');
  if (to.startsWith('/payments')) return t('Pay');
  if (to.startsWith('/admin')) return t('Activate');
  return t('Edit');
}

export function AttentionPanel({ items }: { items: readonly AttentionItem[] }) {
  const { t } = useTranslation();
  const location = useLocation(); // the opened item will know where "← Back" leads
  return (
    <section className="home-card" aria-labelledby="home-attention">
      <div className="home-card-head">
        <h2 id="home-attention">{t('Needs your attention')}</h2>
        {items.length > 0 && <span className="home-card-count">{items.length}</span>}
      </div>
      {items.length === 0 ? (
        // An empty space would look like an error, so we say clearly that all is well
        <p className="home-empty">{t('Nothing right now – all done.')}</p>
      ) : (
        <ul className="attention-list">
          {items.slice(0, LIMIT).map((item) => (
            <li key={item.key} className="attention-item">
              <div className="attention-what">
                <Link to={item.to} state={cameFrom(location)} className="attention-title">
                  <span className="attention-id">{item.label}</span> {item.text}
                </Link>
                <span className="attention-why">{item.note}</span>
              </div>
              <span className="attention-amount">{item.amount === null ? '' : formatMoney(item.amount)}</span>
              <Link to={item.to} state={cameFrom(location)} className="button button-small button-quiet attention-go" tabIndex={-1} aria-hidden="true">
                {actionFor(item)} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length > LIMIT && <p className="home-card-foot">{t('Showing the {{limit}} oldest of {{count}}.', { limit: LIMIT, count: items.length })}</p>}
    </section>
  );
}
