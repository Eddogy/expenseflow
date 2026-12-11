import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { listenToasts, showToast, type ToastMessage } from '../lib/toast.ts';
import { Icon } from './Icon.tsx';

// ============================================================================
// Toast.tsx – trumpas pranešimas ekrano apačioje („Išlaida #66 patvirtinta.“), kuris po kelių sekundžių pats dingsta.
// Anksčiau toks pranešimas buvo žalia juosta puslapio viršuje ir stumdė visą turinį žemyn; dabar jis atsiranda virš
// turinio, netrukdo ir pasitraukia pats – kaip daugumoje programų.
//
// Iš kur ateina pranešimai:
//   1) po perėjimo į kitą puslapį – per nuorodos būseną: navigate('/approvals', { state: { flash: '…' } });
//   2) be perėjimo (pvz., masinis tvirtinimas tame pačiame puslapyje) – iškvietus showToast('…') (lib/toast.ts).
// ToastHost dedamas į rėmus (Layout, AuthLayout) vieną kartą; pranešimą skaitytuvas perskaito pats (role="status").
// ============================================================================

const SHOW_MS = 5000; // tiek laiko pranešimas matomas (klaidos – dvigubai ilgiau, kad spėtum perskaityti)

export function ToastHost() {
  const location = useLocation();
  const navigate = useNavigate();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // Užsiregistruojame kaip pranešimų gavėjas
  useEffect(() => {
    return listenToasts((next) => {
      setLeaving(false);
      setToast(next);
    });
  }, []);

  // Pranešimas iš nuorodos būsenos ({ flash: '…' }). Parodžius jis iš būsenos išimamas (kitos reikšmės lieka),
  // kad perkrovus puslapį neatsirastų dar kartą.
  const state: unknown = location.state;
  const flash = typeof state === 'object' && state !== null && 'flash' in state && typeof state.flash === 'string' ? state.flash : null;
  useEffect(() => {
    if (flash === null || typeof state !== 'object' || state === null) return;
    showToast(flash);
    const rest = Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'flash'));
    void navigate(location.pathname + location.search, { replace: true, state: rest });
  }, [flash, state, navigate, location.pathname, location.search]);

  // Laikmatis: po kelių sekundžių pranešimas pradeda trauktis (animacija), o pasibaigus animacijai – dingsta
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
