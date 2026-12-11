import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { listenToasts, showToast, type ToastMessage } from '../lib/toast.ts';
import { Icon } from './Icon.tsx';

// Trumpas pranešimas apačioje („Išlaida #66 patvirtinta.“), dingsta pats.
// Ateina per navigate(..., { state: { flash } }) arba showToast().

const SHOW_MS = 5000; // tiek laiko pranešimas matomas (klaidos – dvigubai ilgiau, kad spėtum perskaityti)

export function ToastHost() {
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return listenToasts((next) => {
      setLeaving(false);
      setToast(next);
    });
  }, []);

  // Parodžius flash išimamas iš būsenos – perkrovus neatsiras dar kartą
  const state: unknown = location.state;
  const flash = typeof state === 'object' && state !== null && 'flash' in state && typeof state.flash === 'string' ? state.flash : null;
  useEffect(() => {
    if (flash === null || typeof state !== 'object' || state === null) return;
    showToast(flash);
    const rest = Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'flash'));
    void navigate(location.pathname + location.search, { replace: true, state: rest });
  }, [flash, state, navigate, location.pathname, location.search]);

  useEffect(() => {
    if (toast === null) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLeaving(true), toast.kind === 'danger' ? SHOW_MS * 2 : SHOW_MS);
    return () => window.clearTimeout(timer.current);
  }, [toast]);

  if (toast === null) return null;
  return (
    <div
      key={toast.id}
      className={`toast toast-${toast.kind}${leaving ? ' is-leaving' : ''}`}
      role={toast.kind === 'danger' ? 'alert' : 'status'}
      onAnimationEnd={() => {
        if (leaving) setToast(null);
      }}
    >
      <Icon name={toast.kind === 'danger' ? 'alert' : 'approve'} className="toast-icon" />
      <span>{toast.text}</span>
      <button type="button" className="toast-close" aria-label="Uždaryti pranešimą" onClick={() => setLeaving(true)}>
        <Icon name="close" />
      </button>
    </div>
  );
}
