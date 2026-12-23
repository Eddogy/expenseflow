import type { MenuCounts } from '../../api/types.ts';

// The numbers of "Needs your attention" come from the server (/dashboard), so home, the bell and the menu match.

/** The numbers next to menu items: how many things wait on that page (like "Inbox 3" in email). Zero is not shown. */
export function menuCounts(counts: MenuCounts | undefined): Partial<Record<string, number>> {
  if (counts === undefined) return {};
  return {
    '/expenses': counts.toFix, // my rejected expenses and those to be corrected
    '/approvals': counts.approvals,
    '/payments': counts.payments,
    '/admin/users': counts.pendingAccounts,
  };
}

/** Everything that waits for this person (the number on the bell). */
export function totalAttention(counts: MenuCounts | undefined): number {
  return counts === undefined ? 0 : counts.toFix + counts.approvals + counts.payments + counts.pendingAccounts;
}
