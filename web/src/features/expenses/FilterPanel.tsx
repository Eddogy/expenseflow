import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';

// ============================================================================
// FilterPanel.tsx – filtrų apgaubas. Plačiame ekrane (kompiuteris) filtrai visada matomi. Siaurame (telefonas) septyni
// laukai užimtų visą ekraną ir lentelė prasidėtų labai žemai, todėl jie slepiami už mygtuko „Filtrai“ (su įjungtų filtrų
// skaičiumi) – kaip daro dauguma programų telefone. <details> / <summary> – naršyklės „atsidaro / užsidaro“ elementas:
// klaviatūra (Enter, tarpas) ir skaitytuvas veikia patys, nereikia jokio ARIA.
// ============================================================================
export function FilterPanel({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const wide = useMediaQuery('(min-width: 641px)'); // tas pats slenkstis kaip site.css telefono taisyklėse
  const [open, setOpen] = useState(false);

  if (wide) return <>{children}</>;

  return (
    <details className="filter-panel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Filtrai
        {activeCount > 0 && <span className="filter-count">{activeCount}</span>}
      </summary>
      {children}
    </details>
  );
}
