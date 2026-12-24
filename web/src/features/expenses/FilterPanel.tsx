import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMediaQuery } from '../../lib/useMediaQuery.ts';

// The wrapper of the filters: behind "Filters" (<details>) on a phone, always visible on a computer.
export function FilterPanel({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const { t } = useTranslation();
  const wide = useMediaQuery('(min-width: 641px)'); // the same width as in the phone rules of forms.css
  const [open, setOpen] = useState(false);

  if (wide) return <>{children}</>;

  return (
    <details className="filter-panel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {t('Filters')}
        {activeCount > 0 && <span className="filter-count">{activeCount}</span>}
      </summary>
      {children}
    </details>
  );
}
