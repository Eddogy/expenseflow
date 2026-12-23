import type { ReactNode } from 'react';

// The top of a page: a large title on the left, its tools on the right.
// docTitle – the title of the browser tab, if different.
export function PageHeader({ title, subtitle, actions, docTitle }: { title: string; subtitle?: ReactNode; actions?: ReactNode; docTitle?: string }) {
  return (
    <header className="page-head">
      {/* The <title> of each page (WCAG 2.4.2); React 19 moves it to <head> */}
      <title>{`${docTitle ?? title} – ExpenseFlow`}</title>
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
