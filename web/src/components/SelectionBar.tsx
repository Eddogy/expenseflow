import { useEffect, type ReactNode } from 'react';

// Žymėjimo juosta apačioje: atsiranda tik pažymėjus eilutes, rodo kiekį, sumą ir pagrindinį veiksmą.
interface SelectionBarProps {
  count: number; // kiek pažymėta (0 – juostos nėra)
  summary: string; // pvz., „Pažymėta: 3, suma 261,21 €“
  onClear: () => void; // atžymėti visas
  children: ReactNode; // pagrindinis veiksmas (mygtukas)
}

export function SelectionBar({ count, summary, onClear, children }: SelectionBarProps) {
  // Kol juosta matoma, apačioje paliekama vietos, kad neuždengtų paskutinės eilutės
  useEffect(() => {
    if (count === 0) return;
    document.documentElement.classList.add('has-selection');
    return () => document.documentElement.classList.remove('has-selection');
  }, [count]);

  if (count === 0) return null;
  return (
    <>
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
