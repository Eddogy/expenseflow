import type { ReactNode } from 'react';
import { Link } from 'react-router';

// A summary card: the whole card is one link to the page with those numbers.

// to – where a click leads; label – the name of the card (text or a badge, so ReactNode);
// value – the large number (already formatted); hint – an optional smaller line (e.g. an amount).
export function StatCard({ to, label, value, hint }: { to: string; label: ReactNode; value: string; hint?: string }) {
  return (
    <Link to={to} className="stat-card">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </Link>
  );
}
