// Šviesi / tamsi tema: atributas data-theme ant <html>, spalvos – site.css.

export type Theme = 'light' | 'dark';

// Įsimenamas tik naudotojo pasirinkimas; kol jo nėra, sekama sistema.
// Tą patį raktą skaito public/theme-init.js, kad tema būtų nustatyta prieš pirmą piešimą.
const storageKey = 'expenseflow-theme-choice';
const systemDark = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();

export function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function systemTheme(): Theme {
  return matchMedia(systemDark).matches ? 'dark' : 'light';
}

/** Naudotojo pasirinkimas arba null, jei dar nesirinko. */
function storedChoice(): Theme | null {
  // Privačiame lange localStorage gali mesti klaidą
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

/** Naudotojo pasirinkimas, kitaip – sistemos tema. */
export function initialTheme(): Theme {
  return storedChoice() ?? systemTheme();
}

/** Kol naudotojas nesirinko, tema keičiasi kartu su sistema. */
export function followSystemTheme(): void {
  matchMedia(systemDark).addEventListener('change', () => {
    if (storedChoice() === null) applyTheme(systemTheme());
  });
}

/** Pritaiko temą neįsimindamas. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}

/** Pritaiko ir įsimena naudotojo pasirinkimą. */
export function chooseTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Neįsiminta, bet šiam apsilankymui tema pritaikyta
  }
}

/** Prenumerata useSyncExternalStore. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
