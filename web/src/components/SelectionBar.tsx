import { useEffect, type ReactNode } from 'react';

// ============================================================================
// SelectionBar.tsx – žymėjimo juosta: atsiranda ekrano apačioje TIK pažymėjus eilutes (kaip Gmail ar Linear).
// Rodo, kiek pažymėta ir už kiek, leidžia viską atžymėti ir atlikti pagrindinį veiksmą (pvz., „Apmokėti per banką“,
// „Patvirtinti“). Kodėl ne juosta virš lentelės: ji stovėdavo visada, net kai nieko nepažymėta, ir užimdavo vietą;
// apačioje veiksmas visada po ranka, nesvarbu, kiek nuslinkta.
// ============================================================================
interface SelectionBarProps {
  count: number; // kiek pažymėta (0 – juostos nėra)
  summary: string; // pvz., „Pažymėta: 3, suma 261,21 €“
  onClear: () => void; // atžymėti visas
  children: ReactNode; // pagrindinis veiksmas (mygtukas)
}

export function SelectionBar({ count, summary, onClear, children }: SelectionBarProps) {
  // Kol juosta matoma, puslapiui pridedama klasė: apačioje paliekama vietos, kad juosta neuždengtų paskutinės eilutės
  useEffect(() => {
    if (count === 0) return;
    document.documentElement.classList.add('has-selection');
    return () => document.documentElement.classList.remove('has-selection');
  }, [count]);

  if (count === 0) return null;
  return (
    <>
    {/* role="region" + aria-label – skaitytuvas gali rasti juostą; aria-live – praneša, kiek pažymėta */}
    <div className="selection-bar" role="region" aria-label="Pažymėtos išlaidos">
      <span className="selection-bar-text" aria-live="polite">
        {summary}
      </span>
      <button type="button" className="btn btn-sm selection-bar-clear" onClick={onClear}>
        Atžymėti
      </button>
      {children}
    </div>
    </>
  );
}
