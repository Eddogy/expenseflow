import type { MenuCounts } from '../../api/types.ts';

// ============================================================================
// attention.ts – „Reikia jūsų dėmesio“: darbų sąrašą ir skaičius apskaičiuoja SERVERIS (GET /api/v1/dashboard), nes tik jis
// mato visas išlaidas ir paskyras. Čia – tik skaičių perdavimas meniu punktams. Pradžios puslapis, varpelis ir meniu
// naudoja tą patį serverio atsakymą, todėl skaičiai visur sutampa.
// ============================================================================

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
