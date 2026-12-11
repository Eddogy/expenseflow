import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';

// Filtrų apgaubas: telefone slepiami už „Filtrai“ (<details>), kompiuteryje visada matomi.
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
