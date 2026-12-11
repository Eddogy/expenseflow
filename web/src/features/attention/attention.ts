import type { MenuCounts } from '../../api/types.ts';

// „Reikia jūsų dėmesio“ skaičiai ateina iš serverio (/dashboard) – pradžia, varpelis ir meniu sutampa.

/** Skaičiai prie meniu punktų: kiek darbų laukia tame puslapyje (kaip el. pašte „Gauta 3“). Nulis nerodomas. */
export function menuCounts(counts: MenuCounts | undefined): Partial<Record<string, number>> {
  if (counts === undefined) return {};
  return {
    '/expenses': counts.toFix, // mano atmestos ir taisytinos
    '/approvals': counts.approvals,
    '/payments': counts.payments,
    '/admin/users': counts.pendingAccounts,
  };
}

/** Iš viso darbų, laukiančių šio žmogaus (skaičius ant varpelio). */
export function totalAttention(counts: MenuCounts | undefined): number {
  return counts === undefined ? 0 : counts.toFix + counts.approvals + counts.payments + counts.pendingAccounts;
}
