import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { dashboardQuery } from '../api/queries.ts';
import { totalAttention } from '../features/attention/attention.ts';
import { formatMoney } from '../lib/format.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import { Icon } from './Icon.tsx';

// The bell: how many items wait for the user's action, and a list of them on click.
export function AttentionBell({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  // The bell is drawn in two bars, so its id must be unique
  const panelId = useId();
  // The server calculates the list and the number
  const dashboard = useQuery(dashboardQuery()).data;
  const items = dashboard?.attention ?? [];
  const count = totalAttention(dashboard?.counts);
  const { open, ref, toggle, close } = useDropdown();
  // On the home page a link to it is not needed
  const onHome = useLocation().pathname === '/';

  return (
    <div className={`bell ${className}`} ref={ref}>
      {/* The number on the icon is for the eyes only; a screen reader gets it from aria-label */}
      <button
        type="button"
        className="icon-button bell-button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={count === 0 ? t('Needs your attention: nothing') : t('Needs your attention: {{count}}', { count })}
        title={t('Needs your attention')}
      >
        <Icon name="bell" />
        {count > 0 && (
          <span className="bell-count" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      <div id={panelId} hidden={!open} className="user-panel bell-panel">
        <p className="bell-title">
          {t('Needs your attention')}{count > 0 && <span className="bell-title-count">{count}</span>}
        </p>
        {count === 0 ? (
          <p className="bell-empty">{t('Nothing right now.')}</p>
        ) : (
          // Only the items scroll, the title and the bottom link stay in place
          <div className="bell-list">
            {items.map((item) => (
              <Link key={item.key} to={item.to} className="account-link bell-item" onClick={close}>
                <span className="bell-item-head">
                  <strong>{item.label}</strong>
                  {item.amount !== null && <span>{formatMoney(item.amount)}</span>}
                </span>
                <span>{item.text}</span>
                <span className="bell-item-note">{item.note}</span>
              </Link>
            ))}
          </div>
        )}
        {!onHome && (
          <Link to="/" className="account-link bell-all" onClick={close}>
            {t('Open the home page')}
          </Link>
        )}
      </div>
    </div>
  );
}
