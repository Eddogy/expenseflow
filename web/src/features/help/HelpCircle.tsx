import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Role } from '../../api/types.ts';
import { Icon } from '../../components/Icon.tsx';
import type { useDropdown } from '../../lib/useDropdown.ts';

// Nobody needs the answers before asking, so they are loaded with the first press
const HelpPanel = lazy(() => import('./HelpPanel.tsx').then((m) => ({ default: m.HelpPanel })));

interface HelpCircleProps {
  /** A computer has it in the bar: its corner is full of buttons that must not be covered. Smaller screens have it in the corner. */
  place: 'bar' | 'corner';
  roles: readonly Role[];
  /** Comes from outside, because the menu of a phone opens the same answers. */
  dropdown: ReturnType<typeof useDropdown>;
  inert?: boolean;
}

/** The "?" with the answers to common questions. */
export function HelpCircle({ place, roles, dropdown, inert }: HelpCircleProps) {
  const { t } = useTranslation();
  const { open, ref, toggle, close } = dropdown;
  const isReadingDown = useReadingDown();
  const isCornerFree = useCornerIsFree();
  const panelId = useId();
  const state = open ? 'is-open' : isReadingDown ? 'is-aside' : '';

  return (
    <div className={`help help-${place} ${state} ${isCornerFree ? 'is-low' : ''}`} ref={ref} inert={inert}>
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

/** True when the buttons of a form end higher up, as on a short page: the corner is empty then, and the circle need not stand above them. */
function useCornerIsFree(): boolean {
  const [isFree, setIsFree] = useState(false);
  useEffect(() => {
    const look = () => {
      const buttons = document.querySelector('.form-actions, .decision-actions');
      setIsFree(buttons !== null && buttons.getBoundingClientRect().bottom < window.innerHeight - 70); // 70 px: the circle and its margin
    };
    const observer = new ResizeObserver(look);
    observer.observe(document.body);
    window.addEventListener('resize', look);
    window.addEventListener('scroll', look, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', look);
      window.removeEventListener('scroll', look);
    };
  }, []);
  return isFree;
}

/** True while the page moves down: on a phone the circle steps aside then, so that it never covers what is being read. */
function useReadingDown(): boolean {
  const [isDown, setIsDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      if (Math.abs(now - last) < 8) return; // a trembling finger
      setIsDown(now > last);
      last = now;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return isDown;
}
