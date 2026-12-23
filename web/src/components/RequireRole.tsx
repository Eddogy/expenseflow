import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useRoles } from '../auth/useAuth.ts';
import type { Role } from '../api/types.ts';
import { ErrorReceipt } from './ErrorReceipt.tsx';
import { PageHeader } from './PageHeader.tsx';

// Guards a page: another role sees "Access denied". This is only a convenience, the real check is on the server (403).
export function RequireRole({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  const mine = useRoles();
  if (mine.some((r) => roles.includes(r))) return children;
  return <AccessDenied />;
}

/** "Access denied" looks like "Page not found"; pages that get a 403 from the server use it too. */
export function AccessDenied() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('Access denied')} />
      <ErrorReceipt code={403} stamp={t('NO ENTRY')} lines={[[t('Doors knocked on'), '1'], [t('Doors opened'), '0']]}>
        <p>{t('This page is for another role. If you need access, ask your administrator.')}</p>
        {/* The same code the server would return, like "404" on the not-found page */}
        <p className="muted">{t('Error code: 403')}</p>
        <Link to="/" className="button button-main">
          {t('Go to the home page')}
        </Link>
      </ErrorReceipt>
    </>
  );
}
