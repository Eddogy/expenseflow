import { describe, expect, it } from 'vitest';
import { rightsOf, rolesFor, sameRights } from './roles.ts';

describe('account rights', () => {
  it('reads the rights from the role list', () => {
    expect(rightsOf(['Darbuotojas', 'Vadovas'])).toEqual({ manager: true, extra: '' });
    expect(rightsOf(['Buhalteris'])).toEqual({ manager: false, extra: 'Buhalteris' });
    expect(rightsOf([])).toEqual({ manager: false, extra: '' });
  });

  it('builds the role list the server expects', () => {
    expect(rolesFor({ manager: false, extra: '' })).toEqual(['Darbuotojas']);
    expect(rolesFor({ manager: true, extra: 'Buhalteris' })).toEqual(['Darbuotojas', 'Vadovas', 'Buhalteris']);
  });

  it('survives a round trip', () => {
    const rights = { manager: true, extra: 'Administratorius' } as const;
    expect(sameRights(rightsOf(rolesFor(rights)), rights)).toBe(true);
  });
});
