// Vadovų grandinėje negali susidaryti ratas (A → B → A), R2.
export interface ManagerLink {
  id: number;
  managerId: number | null;
}

/**
 * Ar parinkus šį vadovą susidarytų ratas: einame aukštyn per vadovus ir ieškome paties darbuotojo.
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
