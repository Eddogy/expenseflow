import { useSyncExternalStore } from 'react';
import { chooseTheme, readTheme, subscribeTheme, type Theme } from '../lib/theme.ts';
import { Icon } from './Icon.tsx';

// ============================================================================
// ThemeToggle.tsx – šviesios / tamsios temos jungiklis (mygtukas su saule arba mėnuliu).
// Jungiklis yra keliose vietose (naudotojo meniu, ištraukiamas meniu telefone, prisijungimo puslapio poraštė); visi turi rodyti tą patį.
// ============================================================================

// compact = true – tik ikona (siaura juosta telefone); false – ikona ir žodžiai (ištraukiamas meniu).
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  // useSyncExternalStore – React „klausosi“ reikšmės, kuri gyvena UŽ komponento ribų (čia – atributas
  // data-theme ant <html>). Argumentai: (kaip užsiprenumeruoti, kaip perskaityti dabartinę reikšmę).
  // Kodėl ne useState: su dviem useState jungikliais kiekvienas turėtų savo „atmintį“ ir galėtų
  // parodyti skirtingai; čia abu skaito tą patį šaltinį.
  const theme = useSyncExternalStore(subscribeTheme, readTheme);

  // Rodome ne dabartinę, o TOKIĄ temą, į kurią paspaudus persijungsime (įprasta jungikliams).
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Šviesi tema' : 'Tamsi tema';

  return (
    // aria-label ir title – kad mygtukas be teksto (compact) būtų suprantamas ekrano skaitykloms ir pelės užvedimu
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
