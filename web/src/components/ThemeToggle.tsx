import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { chooseTheme, readTheme, subscribeTheme, type Theme } from '../lib/theme.ts';
import { Icon } from './Icon.tsx';

// The switch between the light and dark themes; it is in several places and they all show the same.

// compact = true – only the icon (the narrow bar on a phone); false – the icon and words (the slide-out menu).
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  // useSyncExternalStore: all switches read the same data-theme attribute of <html>
  const theme = useSyncExternalStore(subscribeTheme, readTheme);

  // It shows not the current theme but the one a click will switch to (as switches usually do).
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? t('Light theme') : t('Dark theme');

  return (
    <button
      type="button"
      className={compact ? 'icon-button' : 'theme-toggle'}
      onClick={() => chooseTheme(next)}
      aria-label={label}
      title={label}
    >
      <Icon name={next === 'light' ? 'sun' : 'moon'} />
      {!compact && <span>{label}</span>}
    </button>
  );
}
