import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link, useLocation } from 'react-router';
import { dashboardQuery } from '../api/queries.ts';
import { totalAttention } from '../features/attention/attention.ts';
import { formatMoney } from '../lib/format.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import { Icon } from './Icon.tsx';

// Varpelis: kiek įrašų laukia naudotojo veiksmo, paspaudus – jų sąrašas.
export function AttentionBell({ className = '' }: { className?: string }) {
  // Varpelis piešiamas dviejose juostose, todėl id turi būti unikalus
  const panelId = useId();
  // Sąrašą ir skaičių apskaičiuoja serveris
  const dashboard = useQuery(dashboardQuery()).data;
  const items = dashboard?.attention ?? [];
  const count = totalAttention(dashboard?.counts);
  const { open, ref, toggle, close } = useDropdown();
  // Pradžios puslapyje nuoroda į jį nereikalinga
  const onHome = useLocation().pathname === '/';

  return (
    <div className={`bell ${className}`} ref={ref}>
      {/* Skaičius ant ikonos – tik akims, skaitytuvui jis pasakomas aria-label */}
      <button
        type="button"
        className="icon-btn bell-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={count === 0 ? 'Reikia jūsų dėmesio: nieko' : `Reikia jūsų dėmesio: ${count}`}
        title="Reikia jūsų dėmesio"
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
          Reikia jūsų dėmesio{count > 0 && <span className="bell-title-count">{count}</span>}
        </p>
        {count === 0 ? (
          <p className="bell-empty">Šiuo metu nieko nereikia.</p>
        ) : (
          // Slenka tik įrašai, antraštė ir apatinė nuoroda lieka vietoje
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
            Atidaryti pradžios puslapį
          </Link>
        )}
      </div>
    </div>
  );
}
