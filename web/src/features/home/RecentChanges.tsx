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
  const query = useQuery(auditQuery({ page: 1, pageSize: 5 }));
  return (
    <section className="home-card" aria-labelledby="home-changes">
      <div className="home-card-head">
        <h2 id="home-changes">{t('Latest changes')}</h2>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <p className="home-empty">{t('Nothing has been changed yet.')}</p>
      ) : (
        <ul className="attention-list">
          {query.data.items.map((e) => (
            <li key={e.id} className="attention-item">
              <div className="attention-what">
                <span className="attention-title">
                  {auditActionLabel(e.action)} <span className="attention-id">{entityTypeLabel(e.entityType)} #{e.entityId}</span>
                </span>
                <span className="attention-why">{e.userEmail ?? t('system')}</span>
              </div>
              <span className="muted nowrap">{formatDateTime(e.occurredAt)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="home-card-foot">
        <Link to="/admin/audit">{t('Open the audit log')}</Link>
      </p>
    </section>
  );
}
