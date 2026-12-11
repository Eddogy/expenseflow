import type { ReactNode } from 'react';
import { Link } from 'react-router';

// ============================================================================
// StatCard.tsx – suvestinės kortelė: pavadinimas, didelis skaičius ir trumpas paaiškinimas.
// Visa kortelė yra viena nuoroda (paspaudžiamas visas plotas), todėl iš suvestinės vienu paspaudimu
// patenkama į puslapį, kuriame tie skaičiai išvardinti. Išvaizdą (dydį, rėmelį) valdo site.css (.stat-card).
// ============================================================================

// Savybės: to – kur veda paspaudus; label – kortelės pavadinimas (tekstas ar žymuo, todėl ReactNode);
// value – didelis skaičius (jau suformatuotas tekstas); hint – neprivaloma smulkesnė eilutė (pvz., suma).
export function StatCard({ to, label, value, hint }: { to: string; label: ReactNode; value: string; hint?: string }) {
  return (
    <Link to={to} className="stat-card">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </Link>
  );
}
