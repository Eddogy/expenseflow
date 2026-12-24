import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { ApprovalQueueItem } from '../../api/types.ts';
import { lacksDocument } from '../../lib/documents.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { daysSince } from '../expenses/expenseHistory.ts';
import { totalAmount } from '../queue/filterQueue.ts';
import { canBulkApprove } from './canBulkApprove.ts';
import { Icon } from '../../components/Icon.tsx';

interface QueueListProps {
  items: readonly ApprovalQueueItem[];
  knownIds: ReadonlySet<number>; // the others have arrived while the page was open
  activeId: number | null; // the expense that is open next to the list
  leavingIds: ReadonlySet<number>; // decided a moment ago, fading now
  selectedIds: ReadonlySet<number>;
  onSelect: (ids: ReadonlySet<number>) => void;
}

/** The pile that waits: a click opens an expense, ticks mark the ones to approve together. */
export function QueueList({ items, knownIds, activeId, leavingIds, selectedIds, onSelect }: QueueListProps) {
  const { t } = useTranslation();
  const { search } = useLocation(); // the filters stay when another expense is opened
  const selectable = items.filter((d) => canBulkApprove(d) && !leavingIds.has(d.id));
  const allSelected = selectable.length > 0 && selectable.every((d) => selectedIds.has(d.id));
  const waiting = items.filter((d) => !leavingIds.has(d.id));
  const asked = items.filter((d) => d.waitsForAnswer); // filterQueue has put them at the end

  const toggle = (id: number, on: boolean) => {
    const next = new Set(selectedIds);
    if (on) next.add(id);
    else next.delete(id);
    onSelect(next);
  };

  // After a decision the next expense opens by itself, so its row must be on the screen
  const active = useRef<HTMLLIElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  return (
    <div className="queue">
      <div className="queue-head">
        <input
          type="checkbox"
          aria-label={t('Select all expenses without warnings')}
          checked={allSelected}
          disabled={selectable.length === 0}
          onChange={(e) => onSelect(e.target.checked ? new Set(selectable.map((d) => d.id)) : new Set())}
        />
        <span aria-live="polite">{t('{{count}} expenses', { count: waiting.length })}</span>
        <b>{formatMoney(totalAmount(waiting))}</b>
      </div>
      <ul className="queue-list" aria-label={t('Expenses to approve')}>
        {items.map((d) => {
          const leaving = leavingIds.has(d.id);
          const isActive = d.id === activeId;
          // A missing document is the first thing to know: such an expense cannot be approved
          const notes = [...(lacksDocument(d) ? [t('No document – cannot be approved')] : []), ...d.warnings.map((w) => w.message)];
          return (
            <Fragment key={d.id}>
            {d === asked[0] && <li className="queue-part">{t('You asked and wait for an answer')}</li>}
            <li ref={isActive ? active : undefined} className={`queue-item${isActive ? ' is-active' : ''}${leaving ? ' is-leaving' : knownIds.has(d.id) ? '' : ' is-new'}`}>
              {canBulkApprove(d) && !leaving && (
                <input type="checkbox" aria-label={t('Select expense #{{id}} to approve together', { id: d.id })} checked={selectedIds.has(d.id)} onChange={(e) => toggle(d.id, e.target.checked)} />
              )}
              <Link to={`/approvals/${d.id}${search}`} aria-current={isActive ? 'true' : undefined}>
                <span className="queue-what">
                  <strong>{d.vendorName}</strong>
                  <b>{formatMoney(d.amount)}</b>
                </span>
                <span className="queue-who">
                  <span>{d.employeeName}</span>
                  <span>{formatDate(d.expenseDate)}</span>
                </span>
                {d.answer !== null && (
                  <span className="queue-talk">
                    <Icon name="talk" />
                    <q>{d.answer}</q>
                  </span>
                )}
                {d.reminded && d.answer === null && (
                  <span className="queue-talk">
                    <Icon name="bell" />
                    {t('Reminds you: waiting {{count}} days', { count: daysSince(d.waitingSince) })}
                  </span>
                )}
                {notes.map((note) => (
                  <span key={note} className="queue-note">
                    <Icon name="alert" />
                    {note}
                  </span>
                ))}
              </Link>
            </li>
            </Fragment>
          );
        })}
      </ul>
    </div>
  );
}
