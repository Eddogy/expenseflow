import type { TextKey } from '@/i18n';
import { t } from '@/i18n';

// Which rights an administrator can hand out. The server checks the same rules again.

/** Accountant or administrator, never both: whoever hands out rights must not also pay out money. */
export type Extra = '' | 'Accountant' | 'Administrator';

export interface Rights {
  manager: boolean;
  extra: Extra;
}

export function rightsOf(roles: readonly string[]): Rights {
  return {
    manager: roles.includes('Manager'),
    extra: roles.includes('Administrator') ? 'Administrator' : roles.includes('Accountant') ? 'Accountant' : '',
  };
}

export const sameRights = (a: Rights, b: Rights) => a.manager === b.manager && a.extra === b.extra;

/** The full list of roles, as the server expects it. */
export function rolesFor({ manager, extra }: Rights): string[] {
  return ['Employee', ...(manager ? ['Manager'] : []), ...(extra === '' ? [] : [extra])];
}

const names: Record<string, TextKey> = { Employee: 'Employee', Manager: 'Manager', Accountant: 'Accountant', Administrator: 'Administrator' };
export const roleLabel = (role: string): string => (names[role] ? t(names[role]) : role);

/** "Manager, administrator". An employee without other rights is only that. */
export function rightsLabel(roles: readonly string[]): string {
  const special = roles.filter((role) => role !== 'Employee');
  return (special.length > 0 ? special : ['Employee']).map((role, i) => (i === 0 ? roleLabel(role) : roleLabel(role).toLowerCase())).join(', ');
}
