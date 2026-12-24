import { describe, expect, it } from 'vitest';
import { wouldCreateCycle } from './managerCycle.ts';

// A chain of employees: 1 (director) → 2 → 3 → 4, and a separate 5 without a manager
const list = [
  { id: 1, managerId: null },
  { id: 2, managerId: 1 },
  { id: 3, managerId: 2 },
  { id: 4, managerId: 3 },
  { id: 5, managerId: null },
];

describe('wouldCreateCycle (choosing a manager)', () => {
  it('a person cannot be their own manager', () => {
    expect(wouldCreateCycle(list, 2, 2)).toBe(true);
  });

  it('someone from the team, direct or further down, cannot be chosen', () => {
    expect(wouldCreateCycle(list, 2, 3)).toBe(true);
    expect(wouldCreateCycle(list, 1, 4)).toBe(true);
  });

  it('someone higher in the chain or in another branch can be chosen', () => {
    expect(wouldCreateCycle(list, 4, 1)).toBe(false);
    expect(wouldCreateCycle(list, 3, 5)).toBe(false);
  });

  it('"no manager" never makes a cycle', () => {
    expect(wouldCreateCycle(list, 2, null)).toBe(false);
  });
});
