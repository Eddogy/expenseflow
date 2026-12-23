import type { AdminUser, Employee } from '../../api/types.ts';

// A person has two parts: the record (who they are) and the account (how they sign in). The email brings them together.

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** An account that cannot do anything yet: nobody has linked it with a person or given it a right. */
export const isWaiting = (account: AdminUser) => account.employeeId === null || account.roles.length === 0;

/** The account of a person: the linked one, or a new one registered with the same email. */
export function accountOf(person: Pick<Employee, 'id' | 'email'>, accounts: readonly AdminUser[]): AdminUser | undefined {
  return accounts.find((a) => a.employeeId === person.id) ?? accounts.find((a) => a.employeeId === null && sameEmail(a.email, person.email));
}

/** Active people who cannot sign in yet and have to be invited. Those who registered themselves are in another list. */
export function notJoined(people: readonly Employee[], accounts: readonly AdminUser[]): Employee[] {
  return people.filter((person) => person.isActive && (accountOf(person, accounts)?.hasJoined ?? false) === false);
}

/** Whose account this is: the linked person, or one with the same email who has no account yet. */
export function personOf(account: AdminUser, people: readonly Employee[]): Employee | undefined {
  return account.employeeId === null
    ? people.find((e) => !e.hasAccount && sameEmail(e.email, account.email))
    : people.find((e) => e.id === account.employeeId);
}
