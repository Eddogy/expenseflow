// Which rights an administrator can hand out. The server checks the same rules again.

/** Accountant or administrator, never both: whoever hands out rights must not also pay out money. */
export type Extra = '' | 'Buhalteris' | 'Administratorius';

export interface Rights {
  manager: boolean;
  extra: Extra;
}

export function rightsOf(roles: readonly string[]): Rights {
  return {
    manager: roles.includes('Vadovas'),
    extra: roles.includes('Administratorius') ? 'Administratorius' : roles.includes('Buhalteris') ? 'Buhalteris' : '',
  };
}

export const sameRights = (a: Rights, b: Rights) => a.manager === b.manager && a.extra === b.extra;

/** The full role list the server expects. Someone with no special right is a plain employee. */
export function rolesFor({ manager, extra }: Rights): string[] {
  const roles = ['Darbuotojas'];
  if (manager) roles.push('Vadovas');
  if (extra !== '') roles.push(extra);
  return roles;
}
