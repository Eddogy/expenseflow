import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { auditQuery } from '../../api/queries.ts';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { formatDateTime } from '../../lib/format.ts';
import { auditActionLabel, entityTypeLabel } from '../audit/auditActions.ts';

// "Latest changes" on the administrator's home: the end of the audit log, so that something unusual is seen at once.
export function RecentChanges() {
  const { t } = useTranslation();
  const query = useQuery(auditQuery({ page: 1, pageSize: 7 }));
  return (
    <section aria-labelledby="home-changes">
      <h2 id="home-changes">{t('Latest changes')}</h2>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <p>{t('Nothing has been changed yet.')}</p>
      ) : (
        <div className="paper">
          <ul className="ledger">
            {query.data.items.map((e) => (
              <li key={e.id} className="ledger-row">
                <span>
                  {auditActionLabel(e.action)}
                  <small>
                    {entityTypeLabel(e.entityType)} #{e.entityId}
                  </small>
                </span>
                <span className="muted">
                  {e.userEmail ?? t('system')}
                  <small>{formatDateTime(e.occurredAt)}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="home-more">
        <Link to="/admin/audit">{t('Open the audit log')}</Link>
      </p>
    </section>
  );
}
