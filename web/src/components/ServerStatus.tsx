import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUrl } from '../api/client.ts';
import { Notice } from './Feedback.tsx';

// Shows whether the website can reach the server (API).

// Three states: waiting for an answer, the server answered, the server cannot be reached.
type State = 'checking' | 'ok' | 'down';

export function ServerStatus() {
  const { t } = useTranslation();
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    // Leaving the page cancels the request
    const controller = new AbortController();
    // The address has no https://localhost:7080: we ask the same address the website came from,
    // and Vite (vite.config.ts) passes the request to the server. So the browser needs no CORS check.
    fetch(apiUrl('/api/v1/health'), { signal: controller.signal })
      // response.ok is true for status codes 200–299
      .then((response) => setState(response.ok ? 'ok' : 'down'))
      .catch((error: unknown) => {
        // AbortError: we cancelled it ourselves, so the state does not change
        if (!(error instanceof DOMException && error.name === 'AbortError')) setState('down');
      });
    return () => controller.abort();
  }, []);

  if (state === 'checking') return <Notice kind="warning">{t('Checking whether the server is running…')}</Notice>;
  if (state === 'ok') return <Notice kind="success">{t('The server is running')}</Notice>;
  return (
    <Notice kind="danger" title={t('The server cannot be reached')}>
      {t('Check that the API is running (port 7080).')}
    </Notice>
  );
}
