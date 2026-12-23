import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader.tsx';

// An unknown address. The server always answers 200 for the app, so the route "*" decides that a page was not found.
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('Page not found')} />
      <p>
        {t('The address may be mistyped, or the page no longer exists.')}
      </p>
      {/* The code helps to report the problem to support */}
      <p className="muted">{t('Error code: 404')}</p>
      <Link to="/" className="button button-main">
        {t('Go to the home page')}
      </Link>
    </>
  );
}
