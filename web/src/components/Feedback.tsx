import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { describeError } from '../api/errors.ts';
import { Icon } from './Icon.tsx';

// Pranešimai naudotojui: pastaba, tuščias vaizdas, kraunama, klaida.

/**
  * Pranešimas virš turinio: „warning“ (dėmesio) arba „danger“ (nepavyko). Empty rodomas vietoje turinio.
 */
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

// Pranešimai po veiksmo – Toast.tsx

/** Tuščias vaizdas: kai nėra ką rodyti (pvz., filtras nieko neranda). Paaiškina, kas nutiko, o ne palieka tuščią plotą. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}

/** Rodo, kad duomenys kraunami iš serverio. role="status" – ekrano skaitytuvas pranešimą perskaito pats. */
// Kraunant rodomi pilki būsimo turinio kontūrai; tekstas lieka skaitytuvui
export function Loading({ text = 'Įkeliama…' }: { text?: string }) {
  return (
    <div className="skeleton" role="status">
      <span className="visually-hidden">{text}</span>
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line" aria-hidden="true" />
    </div>
  );
}

/** Serverio ar tinklo klaida su mygtuku „Bandyti dar kartą“. */
const RETRY_S = 10; // po kiek sekundžių bandoma automatiškai

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  // Pranešimas pagal priežastį (api/errors.ts): kas nutiko ir ką daryti
  const info = describeError(error);
  const [when] = useState(() => new Date().toLocaleTimeString('lt-LT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [left, setLeft] = useState(RETRY_S);
  const autoRetry = onRetry !== undefined && info.canRetry;

  // Ryšio ar serverio klaidai – automatinis pakartojimas su atgaline atskaita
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
      {/* Techninė dalis – pagal ją klaidą galima rasti serverio žurnale */}
      <p className="state-meta">
        Kodas {info.code} · {when}
        {info.traceId && <> · užklausa {info.traceId}</>}
      </p>
      <div className="state-actions">
        {info.signIn && (
          <Link to="/login" className="btn btn-primary btn-sm">
            Prisijungti
          </Link>
        )}
        {onRetry && info.canRetry && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
              leftRef.current = RETRY_S;
              setLeft(RETRY_S);
              onRetry();
            }}>
            Bandyti dabar
          </button>
        )}
        {autoRetry && <span className="state-countdown" aria-live="off">Kitas bandymas po {left} s</span>}
      </div>
    </div>
  );
}
