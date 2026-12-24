import { lazy, Suspense, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Role } from '../../api/types.ts';
import { Icon } from '../../components/Icon.tsx';
import { useDropdown } from '../../lib/useDropdown.ts';

// Nobody needs the answers before asking, so they are loaded with the first press
const HelpPanel = lazy(() => import('./HelpPanel.tsx').then((m) => ({ default: m.HelpPanel })));

/** The "?" with the answers to common questions. It stands in the bar, because in a corner it would cover sums and buttons. */
export function HelpCircle({ roles }: { roles: readonly Role[] }) {
  const { t } = useTranslation();
  const { open, ref, toggle, close } = useDropdown();
  const panelId = useId();

  return (
    <div className="help" ref={ref}>
      <button type="button" className="help-circle" aria-expanded={open} aria-controls={panelId} aria-label={t('Questions and answers')} onClick={toggle}>
        <Icon name={open ? 'close' : 'question'} />
      </button>
      <div id={panelId} className="help-panel" hidden={!open}>
        {open && (
          <Suspense fallback={null}>
            <HelpPanel roles={roles} onClose={close} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
