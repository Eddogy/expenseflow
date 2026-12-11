// ============================================================================
// managerCycle.ts – vadovo parinkimo taisyklė: grandinėje negali susidaryti ratas (A vadovas – B, B vadovas – A būtų
// begalinė tvirtinimo grandinė, R2). Gryna funkcija be React, todėl lengva testuoti.
// ============================================================================
export interface ManagerLink {
  id: number;
  managerId: number | null;
}

/**
 * Ar darbuotojui parinkus šį vadovą susidarytų ratas. Einame nuo siūlomo vadovo aukštyn (jo vadovas, to vadovas…) ir
 * žiūrime, ar sutiksime patį darbuotoją.
 */
export function wouldCreateCycle(list: readonly ManagerLink[], employeeId: number, managerId: number | null): boolean {
  const seen = new Set<number>();
  let cursor = managerId;
  while (cursor !== null && !seen.has(cursor)) {
    if (cursor === employeeId) return true;
    seen.add(cursor);
    cursor = list.find((e) => e.id === cursor)?.managerId ?? null;
  }
  return false;
}
