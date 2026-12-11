import { useSyncExternalStore } from 'react';
import { chooseTheme, readTheme, subscribeTheme, type Theme } from '../lib/theme.ts';
import { Icon } from './Icon.tsx';

// Šviesios / tamsios temos jungiklis; keliose vietose, visi rodo tą patį.

// compact = true – tik ikona (siaura juosta telefone); false – ikona ir žodžiai (ištraukiamas meniu).
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  // useSyncExternalStore – visi jungikliai skaito tą patį data-theme atributą ant <html>
  const theme = useSyncExternalStore(subscribeTheme, readTheme);

  // Rodome ne dabartinę, o TOKIĄ temą, į kurią paspaudus persijungsime (įprasta jungikliams).
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Šviesi tema' : 'Tamsi tema';

  return (
    <button
      type="button"
      className={compact ? 'icon-btn' : 'theme-toggle'}
      onClick={() => chooseTheme(next)}
      aria-label={label}
      title={label}
    >
      <Icon name={next === 'light' ? 'sun' : 'moon'} />
      {!compact && <span>{label}</span>}
    </button>
  );
}
