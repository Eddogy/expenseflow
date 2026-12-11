import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { describeError } from '../api/errors.ts';
import { Icon } from './Icon.tsx';

// ============================================================================
// Feedback.tsx – pranešimai naudotojui apie tai, kas vyksta puslapyje.
// Kol kas čia tik „tuščias vaizdas“ ir pranešimas; kraunasi ir klaidos pranešimai atsiras, kai puslapiai gaus duomenis iš
// serverio (API), nes tik tada yra ką „krauti“ ir kas gali nepavykti.
// ============================================================================

/**
 * Pranešimas puslapio viduje: plokščia pastaba su spalvota juostele kairėje. Rūšys: „warning“ (gintaro – dėmesio) ir
 * „danger“ (raudona – atmesta, nepavyko). Neprivaloma antraštė (title) rašoma pusjuode, o po ja – paaiškinimas ir kitas
 * žingsnis. Skirtumas nuo Empty: Empty rodomas VIETOJE turinio, Notice – VIRŠ turinio. role="status" – skaitytuvas jį paskelbia.
 */
export function Notice({ kind, title, children }: { kind: 'warning' | 'danger' | 'success'; title?: string; children: ReactNode }) {
  return (
    <div className={`notice notice-${kind}`} role="status">
      {/* „success“ – varnelė (pavyko), kitos – trikampis su šauktuku (dėmesio) */}
      <Icon name={kind === 'success' ? 'approve' : 'alert'} />
      <div>
        {title && <span className="notice-title">{title}</span>}
        {children}
      </div>
    </div>
  );
}

// Pranešimas po veiksmo („Išlaida pateikta“) dabar rodomas apačioje – žr. Toast.tsx (ToastHost).

/** Tuščias vaizdas: kai nėra ką rodyti (pvz., filtras nieko neranda). Paaiškina, kas nutiko, o ne palieka tuščią plotą. */
export function Empty({ children }: { children: ReactNode }) {
  // role="status" – ekrano skaitytuvas pats perskaito šį tekstą, kai jis atsiranda (pvz., pakeitus filtrą)
  return (
    <div className="empty" role="status">
      {children}
    </div>
  );
}

/** Rodo, kad duomenys kraunami iš serverio. role="status" – ekrano skaitytuvas pranešimą perskaito pats. */
// Įkėlimas – ne užrašas „Įkeliama…“ kortelėje, o pilki būsimo turinio kontūrai su švelniu blyksniu: puslapis
// iškart atrodo „savo vietoje“, o duomenys tik užsipildo. Tekstas lieka skaitytuvui (role="status" + paslėptas tekstas).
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
  // Išsamiai pagal priežastį (api/errors.ts): ne „Nepavyko gauti duomenų“, o kas tiksliai nutiko ir ką daryti
  const info = describeError(error);
  const [when] = useState(() => new Date().toLocaleTimeString('lt-LT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const [left, setLeft] = useState(RETRY_S);
  const autoRetry = onRetry !== undefined && info.canRetry;

  // Kai prasminga (ryšys, serveris) – bandoma automatiškai: atgalinė atskaita kas sekundę, nulyje – naujas bandymas.
  // Skaičius ir naujausia „bandyti“ funkcija laikomi ref'uose: laikmatis nepersikuria kiekvieną kartą perpiešiant.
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
      {/* Techninė dalis – smulkiai: pagal ją administratorius suras klaidą serverio žurnale */}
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
