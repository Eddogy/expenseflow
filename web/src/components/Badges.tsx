import { useTranslation } from 'react-i18next';
import type { ExpenseStatus } from '../api/types.ts';
import { statusLabel } from '../lib/labels.ts';
import { Icon } from './Icon.tsx';
import { StatusIcon } from './StatusIcon.tsx';

// A status is always a word too, so that people who do not see colours can tell it.

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      <StatusIcon status={status} />
      {statusLabel(status)}
    </span>
  );
}

/** The same status as a stamp on paper. */
export function StatusStamp({ status, className = '' }: { status: ExpenseStatus; className?: string }) {
  return <span className={`stamp status-${status.toLowerCase()} ${className}`}>{statusLabel(status)}</span>;
}

/** An inactive item is not offered in new expenses. "Active" is the usual state, so nothing is said about it. */
export function InactiveTag({ active }: { active: boolean }) {
  const { t } = useTranslation();
  return active ? null : <span className="tag tag-inactive">{t('Inactive')}</span>;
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
