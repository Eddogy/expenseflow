import type { Account, Person } from '@/api/types';

// A person has two parts: the record (who they are) and the account (how they sign in). The email brings them together.

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const fullName = (person: Pick<Person, 'firstName' | 'lastName'>) => `${person.firstName} ${person.lastName}`;

/** An account that cannot do anything yet: nobody has linked it with a person or given it a right. */
export const isWaiting = (account: Account) => account.employeeId === null || account.roles.length === 0;

/** The linked account of a person, or a new one registered with the same email. */
export const accountOf = (person: Pick<Person, 'id' | 'email'>, accounts: readonly Account[]): Account | undefined =>
  accounts.find((a) => a.employeeId === person.id) ?? accounts.find((a) => a.employeeId === null && sameEmail(a.email, person.email));

/** Whose account this is: the linked person, or one with the same email who has no account yet. */
export const personOf = (account: Account, people: readonly Person[]): Person | undefined =>
  account.employeeId === null ? people.find((p) => !p.hasAccount && sameEmail(p.email, account.email)) : people.find((p) => p.id === account.employeeId);

/** Would this manager make a circle (A → B → A)? We go up through the managers and look for the person. */
export function wouldMakeCircle(people: readonly Pick<Person, 'id' | 'managerId'>[], personId: number, managerId: number | null): boolean {
  const seen = new Set<number>();
  for (let id = managerId; id !== null && !seen.has(id); id = people.find((p) => p.id === id)?.managerId ?? null) {
    if (id === personId) return true;
    seen.add(id);
  }
  return false;
}

/** One-time links to a page of the website. What stands after "#" is never sent to a server, so the key does not get into its logs. */
export const oneTimeLink = (server: string, page: 'welcome' | 'reset-password', key: { userId: string; token: string }) =>
  `${server}/${page}#user=${encodeURIComponent(key.userId)}&token=${encodeURIComponent(key.token)}`;
