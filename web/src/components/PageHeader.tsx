import type { ReactNode } from 'react';
import { FlowBackground } from './FlowBackground.tsx';

// The page header in the dark band: title, subtitle, buttons.
// docTitle – the title of the browser tab, if different; background – decoration; overlap – the card goes over the band.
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
      {/* The <title> of each page (WCAG 2.4.2); React 19 moves it to <head> */}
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
