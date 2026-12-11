import { describe, expect, it } from 'vitest';
import { wouldCreateCycle } from './managerCycle.ts';

// Darbuotojų grandinė: 1 (direktorius) → 2 → 3 → 4, ir atskiras 5 be vadovo
const list = [
  { id: 1, managerId: null },
  { id: 2, managerId: 1 },
  { id: 3, managerId: 2 },
  { id: 4, managerId: 3 },
  { id: 5, managerId: null },
];

describe('wouldCreateCycle (vadovo parinkimas)', () => {
  it('žmogus negali būti savo paties vadovas', () => {
    expect(wouldCreateCycle(list, 2, 2)).toBe(true);
  });

  it('negalima rinktis savo pavaldinio (tiesioginio ar tolimo)', () => {
    expect(wouldCreateCycle(list, 2, 3)).toBe(true);
    expect(wouldCreateCycle(list, 1, 4)).toBe(true);
  });

  it('galima rinktis vadovą aukščiau grandinėje ar kitoje šakoje', () => {
    expect(wouldCreateCycle(list, 4, 1)).toBe(false);
    expect(wouldCreateCycle(list, 3, 5)).toBe(false);
  });

  it('„be vadovo“ ratų nesukuria', () => {
    expect(wouldCreateCycle(list, 2, null)).toBe(false);
  });
});
