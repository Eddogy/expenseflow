// A chain of managers must not form a circle (A → B → A).
export interface ManagerLink {
  id: number;
  managerId: number | null;
}

/** Would this manager create a circle? We go up through the managers and look for the employee. */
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
