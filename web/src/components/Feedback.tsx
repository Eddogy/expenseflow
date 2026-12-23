import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { describeError } from '../api/errors.ts';
import { Icon } from './Icon.tsx';

// Messages for the user: a note, an empty view, loading, an error.

/** A message above the content: "warning" (attention) or "danger" (failed). Empty is shown instead of the content. */
export function Notice({ kind, title, children }: { kind: 'warning' | 'danger' | 'success'; title?: string; children: ReactNode }) {
  return (
    <div className={`notice notice-${kind}`} role="status">
      <Icon name={kind === 'success' ? 'approve' : 'alert'} />
      <div>
        {title && <span className="notice-title">{title}</span>}
        {children}
      </div>
    </div>
  );
}

// Messages after an action are in Toast.tsx

/** An empty view: there is nothing to show (e.g. a filter finds nothing). It explains what happened instead of leaving blank space. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}

/** Shows that data is loading from the server. role="status": a screen reader reads the message itself. */
// While loading, grey outlines of the coming content are shown; the text stays for screen readers
export function Loading({ text }: { text?: string }) {
  const { t } = useTranslation();
  return (
    <div className="skeleton" role="status">
      <span className="visually-hidden">{text ?? t('Loading…')}</span>
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
    </div>
  );
}

/** A server or network error with a "Try again" button. */
const RETRY_S = 10; // after how many seconds it tries by itself

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  // The message depends on the cause (api/errors.ts): what happened and what to do
  const info = describeError(error);
  const [when] = useState(() => new Date().toLocaleTimeString('lt-LT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [left, setLeft] = useState(RETRY_S);
  const autoRetry = onRetry !== undefined && info.canRetry;

  // For a connection or server error it retries by itself with a countdown
  const leftRef = useRef(RETRY_S);
  const retryRef = useRef(onRetry);
  useEffect(() => {
    retryRef.current = onRetry;
  });
  useEffect(() => {
    if (!autoRetry) return;
    const timer = window.setInterval(() => {
      leftRef.current -= 1;
      if (leftRef.current <= 0) {
        leftRef.current = RETRY_S;
        retryRef.current?.();
      }
      setLeft(leftRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoRetry]);

  return (
    <div className="state-block state-error" role="alert">
      <span className="state-icon">
        <Icon name="alert" />
      </span>
      <p className="state-title">{info.title}</p>
      <p className="state-text">{info.text}</p>
      {/* The technical part: the error can be found in the server log by it */}
      <p className="state-meta">
        {t('Code {{code}} · {{when}}', { code: info.code, when })}
        {info.traceId && <> {t('· request {{traceId}}', { traceId: info.traceId })}</>}
      </p>
      <div className="state-actions">
        {info.signIn && (
          <Link to="/login" className="button button-main button-small">
            {t('Sign in')}
          </Link>
        )}
        {onRetry && info.canRetry && (
          <button type="button" className="button button-second button-small" onClick={() => {
              leftRef.current = RETRY_S;
              setLeft(RETRY_S);
              onRetry();
            }}>
            {t('Try now')}
          </button>
        )}
        {autoRetry && <span className="state-countdown" aria-live="off">{t('Next try in {{left}} s', { left })}</span>}
      </div>
    </div>
  );
}
