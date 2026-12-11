import type { ReactNode } from 'react';
import { FlowBackground } from './FlowBackground.tsx';

// ============================================================================
// PageHeader.tsx – puslapio antraštė tamsioje juostoje: pavadinimas, paantraštė ir mygtukai.
// Neprivalomos galimybės:
//   docTitle – naršyklės kortelės pavadinimas, jei jis turi skirtis nuo matomo (pvz., matoma „Labas, Pauliau“, kortelėje „Pradžia“);
//   background – dekoracija juostos fone, piešiama už teksto; jei nenurodyta – visada fono srautas (FlowBackground),
//                kad visi puslapiai atrodytų kaip viena sistema, o ne tik „Pradžia“;
//   overlap – po juosta iškart eina kortelė, kuri „užlipa“ ant juostos (tik kai pirmas turinys – kortelė, ne tekstas).
// ============================================================================
export function PageHeader({
  title,
  subtitle,
  actions,
  docTitle,
  background,
  overlap = false,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  docTitle?: string;
  background?: ReactNode;
  overlap?: boolean;
}) {
  return (
    <header className={overlap ? 'page-head page-head-overlap' : 'page-head'}>
      {/* Naršyklės kortelės pavadinimas kiekvienam puslapiui (WCAG 2.4.2: puslapis turi turėti aprašantį pavadinimą).
          React 19 pats „pakelia“ <title> į <head>, todėl jį galima rašyti čia, prie puslapio antraštės. */}
      <title>{`${docTitle ?? title} – ExpenseFlow`}</title>
      {background ?? <FlowBackground quiet />}
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
