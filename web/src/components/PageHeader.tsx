import type { ReactNode } from 'react';
import { FlowBackground } from './FlowBackground.tsx';

// The top of a page: black, one piece with the tab of the menu above it. A title, a sentence under it and the tools.
// docTitle – the title of the browser tab, if different.
export function PageHeader({ title, subtitle, actions, docTitle }: { title: string; subtitle?: ReactNode; actions?: ReactNode; docTitle?: string }) {
  return (
    <header className="page-head band night">
      {/* The <title> of each page (WCAG 2.4.2); React 19 moves it to <head> */}
      <title>{`${docTitle ?? title} – ExpenseFlow`}</title>
      <FlowBackground quiet />
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
