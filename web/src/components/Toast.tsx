import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { listenToasts, showToast, type ToastMessage } from '../lib/toast.ts';
import { Icon } from './Icon.tsx';

// A short message at the bottom ("Expense #66 approved."), it disappears by itself.
// It comes through navigate(..., { state: { flash } }) or showToast().

const SHOW_MS = 5000; // how long the message is visible (errors twice as long, to leave time to read them)
const LEAVE_MS = 200; // the same as toast-out in messages.css

export function ToastHost() {
  const { t } = useTranslation();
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

  // Once shown, flash is removed from the state, so it does not come back after a reload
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

  // Not onAnimationEnd: with animations switched off it never comes, and the message would stay for good
  useEffect(() => {
    if (!leaving) return;
    const gone = window.setTimeout(() => setToast(null), LEAVE_MS);
    return () => window.clearTimeout(gone);
  }, [leaving]);

  if (toast === null) return null;
  return (
    <div
      key={toast.id}
      className={`toast toast-${toast.kind}${leaving ? ' is-leaving' : ''}`}
      role={toast.kind === 'danger' ? 'alert' : 'status'}
    >
      <Icon name={toast.kind === 'danger' ? 'alert' : 'approve'} className="toast-icon" />
      <span>{toast.text}</span>
      <button type="button" className="toast-close" aria-label={t('Close message')} onClick={() => setLeaving(true)}>
        <Icon name="close" />
      </button>
    </div>
  );
}
