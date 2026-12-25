import type { Account, Person } from '@/api/types';

import { accountOf, isWaiting, oneTimeLink, personOf, wouldMakeCircle } from './people';
import { rightsLabel, rightsOf, rolesFor } from './rights';

const person = (id: number, email: string, more: Partial<Person> = {}) => ({ id, email, hasAccount: false, managerId: null, ...more }) as Person;
const account = (email: string, more: Partial<Account> = {}) => ({ id: email, email, employeeId: null, roles: [], ...more }) as Account;

describe('a person and their account', () => {
  it('are brought together by the email until they are linked', () => {
    const [ona, account1] = [person(1, 'Ona@firma.lt'), account('ona@firma.lt')];
    expect(accountOf(ona, [account1])).toBe(account1);
    expect(personOf(account1, [ona])).toBe(ona);
  });

  it('do not take the account of somebody else', () => {
    const linked = account('ona@firma.lt', { employeeId: 2 });
    expect(accountOf(person(1, 'ona@firma.lt'), [linked])).toBeUndefined();
    expect(personOf(linked, [person(1, 'ona@firma.lt'), person(2, 'x@firma.lt')])?.id).toBe(2);
  });

  it('wait until the account has a person and a right', () => {
    expect(isWaiting(account('a@firma.lt'))).toBe(true);
    expect(isWaiting(account('a@firma.lt', { employeeId: 1, roles: ['Employee'] }))).toBe(false);
  });
});

describe('managers', () => {
  const people = [person(1, 'a'), person(2, 'b', { managerId: 1 }), person(3, 'c', { managerId: 2 })];
  it('cannot be someone below the person', () => expect(wouldMakeCircle(people, 1, 3)).toBe(true));
  it('can be someone above or nobody', () => {
    expect(wouldMakeCircle(people, 3, 1)).toBe(false);
    expect(wouldMakeCircle(people, 3, null)).toBe(false);
  });
});

describe('rights', () => {
  it('go to the server as the full list of roles', () => {
    expect(rolesFor({ manager: true, extra: 'Accountant' })).toEqual(['Employee', 'Manager', 'Accountant']);
    expect(rolesFor(rightsOf(['Employee']))).toEqual(['Employee']);
  });
  it('are written in one line', () => {
    expect(rightsLabel(['Employee', 'Manager', 'Administrator'])).toBe('Manager, administrator');
    expect(rightsLabel(['Employee'])).toBe('Employee');
  });
});

it('keeps the key of a one-time link after "#", where servers do not see it', () => {
  expect(oneTimeLink('https://firma.lt', 'welcome', { userId: 'u1', token: 'a+b/c=' })).toBe('https://firma.lt/welcome#user=u1&token=a%2Bb%2Fc%3D');
});
