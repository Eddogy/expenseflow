import { describe, expect, it } from 'vitest';
import { rightsOf, rolesFor, sameRights } from './rights.ts';

describe('account rights', () => {
  it('reads the rights from the role list', () => {
    expect(rightsOf(['Employee', 'Manager'])).toEqual({ manager: true, extra: '' });
    expect(rightsOf(['Accountant'])).toEqual({ manager: false, extra: 'Accountant' });
    expect(rightsOf([])).toEqual({ manager: false, extra: '' });
  });

  it('builds the role list the server expects', () => {
    expect(rolesFor({ manager: false, extra: '' })).toEqual(['Employee']);
    expect(rolesFor({ manager: true, extra: 'Accountant' })).toEqual(['Employee', 'Manager', 'Accountant']);
  });

  it('survives a round trip', () => {
    const rights = { manager: true, extra: 'Administrator' } as const;
    expect(sameRights(rightsOf(rolesFor(rights)), rights)).toBe(true);
  });
});
