// Light / dark theme: the data-theme attribute on <html>, the colours are in styles/theme.css.

export type Theme = 'light' | 'dark';

// Only the user's own choice is remembered; until there is one, the theme follows the system.
// public/theme-init.js reads the same key, so that the theme is set before the first paint.
const storageKey = 'expenseflow-theme-choice';
const systemDark = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();

export function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function systemTheme(): Theme {
  return matchMedia(systemDark).matches ? 'dark' : 'light';
}

/** The user's choice, or null if there is none yet. */
function storedChoice(): Theme | null {
  // In a private window localStorage can throw
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

/** The user's choice, otherwise the system theme. */
export function initialTheme(): Theme {
  return storedChoice() ?? systemTheme();
}

/** Until the user chooses, the theme changes together with the system. */
export function followSystemTheme(): void {
  matchMedia(systemDark).addEventListener('change', () => {
    if (storedChoice() === null) applyTheme(systemTheme());
  });
}

/** Applies the theme without remembering it. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}

/** Applies and remembers the user's choice. */
export function chooseTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Not remembered, but the theme works for this visit
  }
}

/** The subscription for useSyncExternalStore. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
