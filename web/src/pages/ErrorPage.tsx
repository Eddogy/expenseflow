import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ErrorReceipt } from '../components/ErrorReceipt.tsx';
import { Logo } from '../components/Logo.tsx';

// The text of the error for a programmer: a route error, an app error with its stack, or another value.
function describeError(error: unknown): string {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`;
  if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`;
  return String(error);
}

// The page of an unexpected error. Without Layout, because the error may have come from it.
export function ErrorPage() {
  const { t } = useTranslation();
  const error = useRouteError();

  // Logged in an effect and not while rendering: StrictMode renders twice and the log would repeat.
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="app-main error-page">
      <title>{t('Error – ExpenseFlow')}</title>
      <Logo />
      <ErrorReceipt code={500} stamp={t('ERROR')} lines={[[t('Unexpected errors'), '1'], [t('Your fault'), '0']]}>
        <h1>{t('An unexpected error occurred')}</h1>
        <p>{t('Reload the page. If it happens again, tell your administrator what you were doing.')}</p>
        <div className="error-actions">
          {/* A real reload and not the router: it clears an app state that may be damaged */}
          <button type="button" className="button button-main" onClick={() => window.location.reload()}>
            {t('Reload the page')}
          </button>
          <a className="button button-second" href={import.meta.env.BASE_URL}>
            {t('Go to the home page')}
          </a>
        </div>
      </ErrorReceipt>

      {/* Technical details only in development: they would show users how the system is built inside */}
      {import.meta.env.DEV && (
        <details className="error-details">
          <summary>{t('Technical details (shown only during development)')}</summary>
          <pre>{describeError(error)}</pre>
        </details>
      )}
    </main>
  );
}
