import type { ReactNode } from 'react';
import { FlowBackground } from './FlowBackground.tsx';

// Puslapio antraštė tamsioje juostoje: pavadinimas, paantraštė, mygtukai.
// docTitle – kortelės pavadinimas, jei skiriasi; background – fono dekoracija; overlap – kortelė užlipa ant juostos.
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
      {/* Kiekvieno puslapio <title> (WCAG 2.4.2); React 19 jį perkelia į <head> */}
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
