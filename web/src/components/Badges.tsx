import type { ReactNode } from 'react';
import type { ExpenseStatus } from '../api/types.ts';

import { statusLabels } from '../lib/labels.ts';
import { Icon } from './Icon.tsx';

// Žymės; būsena rodoma ženklu ir žodžiu, kad ją atskirtų ir neskiriantys spalvų.

// Ženklai 20×20 tinklelyje
const ring = <circle cx="10" cy="10" r="7.2" className="status-ring" />;
const icons: Record<ExpenseStatus, ReactNode> = {
  Pateikta: (
    <>
      {ring}
      <path d="M10 6.5V10l2.3 1.5" />
    </>
  ),
  Patvirtinta: (
    <>
      {ring}
      <path d="m6.8 10.2 2.2 2.2 4.2-4.4" />
    </>
  ),
  Atmesta: (
    <>
      {ring}
      <path d="m7.5 7.5 5 5M12.5 7.5l-5 5" />
    </>
  ),
  Apmoketa: (
    <>
      <circle cx="10" cy="10" r="8" className="status-fill" />
      <path d="m6.6 10.2 2.3 2.3 4.5-4.7" className="status-on-fill" />
    </>
  ),
};

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      {/* Ženklas dekoratyvus – būseną skaitytuvui pasako žodis */}
      <svg className="status-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        {icons[status]}
      </svg>
      {statusLabels[status]}
    </span>
  );
}

/** Tik būsenos ženklas be žodžio (išlaidos eigoje žodis parašytas šalia). Spalvą duoda klasė status-<būsena>. */
export function StatusIcon({ status }: { status: ExpenseStatus }) {
  return (
    <svg className={`status-icon status-${status.toLowerCase()}`} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      {icons[status]}
    </svg>
  );
}

/** Aktyvumo žymė; neaktyvus įrašas nesiūlomas naujose išlaidose (R16). Išsiskiria tik „Neaktyvus“. */
export function ActiveBadge({ active }: { active: boolean }) {
  return <span className={active ? 'active-badge is-active' : 'active-badge'}>{active ? 'Aktyvus' : 'Neaktyvus'}</span>;
}

/** Įspėjimai vadovui (dublikatas, viršytas biudžetas): veiksmui netrukdo, sprendžia žmogus. */
export function WarningList({ warnings }: { warnings: readonly { code: string; message: string }[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="warning-list">
      {warnings.map((w) => (
        <li key={`${w.code}-${w.message}`} className="warning-item">
          <Icon name="alert" className="warning-icon" />
          <span>{w.message}</span>
        </li>
      ))}
    </ul>
  );
}
