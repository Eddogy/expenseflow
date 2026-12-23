// The "Back" link leads to where the user came from (with filters); only allowed addresses are accepted.

import { t, type TextKey } from '../i18n/index.ts';

export interface BackTarget {
  to: string;
  label: string;
}

// Anybody can change the history state, so returning is allowed only to these pages.
const allowed = new Map<string, TextKey>([
  ['/', 'Home'],
  ['/expenses', 'My expenses'],
  ['/all-expenses', 'All expenses'],
  ['/approvals', 'Approval queue'],
  ['/payments', 'Payments'],
  ['/reports/monthly', 'Monthly report'],
]);

// The page of a vendor, project or employee (/vendors/12): the address has a number, so it has its own expression
const catalogPages: Record<string, TextKey> = { vendors: 'Vendor', projects: 'Project', employees: 'Employee' };
const catalogPath = /^\/(vendors|projects|employees)\/[1-9][0-9]{0,8}$/;

const fallback = (): BackTarget => ({ to: '/expenses', label: t('My expenses') });

// The query (after "?"): only letters, digits and a few usual characters; no "#", spaces or backslashes.
const safeQuery = /^(\?[\w\-.%=&+:,~]*)?$/;

/** The state of a link, "where the user came from": <Link to="/expenses/5" state={cameFrom(location)}> */
export function cameFrom(location: { pathname: string; search: string }): { from: string } {
  return { from: location.pathname + location.search };
}

/** A safe "back" address from the state of the link; otherwise fallbackTo. */
export function readBackTarget(state: unknown, fallbackTo: BackTarget = fallback()): BackTarget {
  if (typeof state !== 'object' || state === null || !('from' in state) || typeof state.from !== 'string') return fallbackTo;

  const cut = state.from.indexOf('?');
  const path = cut === -1 ? state.from : state.from.slice(0, cut);
  const query = cut === -1 ? '' : state.from.slice(cut);

  const catalog = catalogPath.exec(path);
  const label = allowed.get(path) ?? (catalog ? catalogPages[catalog[1] ?? ''] : undefined);
  if (label === undefined || query.length > 400 || !safeQuery.test(query)) return fallbackTo;
  return { to: path + query, label: t(label) };
}
