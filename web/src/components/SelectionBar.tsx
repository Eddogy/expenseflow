import { useTranslation } from 'react-i18next';
import { useEffect, type ReactNode } from 'react';

// The selection bar at the bottom: appears when rows are selected and shows the count, the amount and the main action.
interface SelectionBarProps {
  count: number; // how many are selected (0 – no bar)
  summary: string; // e.g. "Selected: 3, total €261.21"
  onClear: () => void; // clear the selection
  children: ReactNode; // the main action (a button)
}

export function SelectionBar({ count, summary, onClear, children }: SelectionBarProps) {
  const { t } = useTranslation();
  // While the bar is visible, space is left at the bottom, so that it does not cover the last row
  useEffect(() => {
    if (count === 0) return;
    document.documentElement.classList.add('has-selection');
    return () => document.documentElement.classList.remove('has-selection');
  }, [count]);

  if (count === 0) return null;
  return (
    <>
    <div className="selection-bar" role="region" aria-label={t('Selected expenses')}>
      <span className="selection-bar-text" aria-live="polite">
        {summary}
      </span>
      <button type="button" className="button button-small selection-bar-clear" onClick={onClear}>
        {t('Clear selection')}
      </button>
      {children}
    </div>
    </>
  );
}
