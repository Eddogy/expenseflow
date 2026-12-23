import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ExpenseStatus } from '../api/types.ts';

import { statusLabel } from '../lib/labels.ts';
import { Icon } from './Icon.tsx';

// Badges. A status has a mark and a word, so that people who do not see colours can tell it too.

// Marks on a 20×20 grid
const ring = <circle cx="10" cy="10" r="7.2" className="status-ring" />;
const icons: Record<ExpenseStatus, ReactNode> = {
  Submitted: (
    <>
      {ring}
      <path d="M10 6.5V10l2.3 1.5" />
    </>
  ),
  Approved: (
    <>
      {ring}
      <path d="m6.8 10.2 2.2 2.2 4.2-4.4" />
    </>
  ),
  Rejected: (
    <>
      {ring}
      <path d="m7.5 7.5 5 5M12.5 7.5l-5 5" />
    </>
  ),
  Paid: (
    <>
      <circle cx="10" cy="10" r="8" className="status-fill" />
      <path d="m6.6 10.2 2.3 2.3 4.5-4.7" className="status-on-fill" />
    </>
  ),
};

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      {/* The mark is decoration; a screen reader gets the status from the word */}
      <svg className="status-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        {icons[status]}
      </svg>
      {statusLabel(status)}
    </span>
  );
}

/** Only the status mark without the word (in the history the word is next to it). The colour comes from the class status-<status>. */
export function StatusIcon({ status }: { status: ExpenseStatus }) {
  return (
    <svg className={`status-icon status-${status.toLowerCase()}`} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      {icons[status]}
    </svg>
  );
}

/** Active or not: an inactive item is not offered in new expenses. Only "Inactive" stands out. */
export function ActiveBadge({ active }: { active: boolean }) {
  const { t } = useTranslation();
  return <span className={active ? 'active-badge is-active' : 'active-badge'}>{active ? t('Active') : t('Inactive')}</span>;
}

/** Warnings for the manager (duplicate, budget exceeded): they do not block the action, the person decides. */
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
