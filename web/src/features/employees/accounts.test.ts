import { describe, expect, it } from 'vitest';
import type { AdminUser, Employee } from '../../api/types.ts';
import { accountOf, isWaiting, notJoined, personOf } from './accounts.ts';

const account = (part: Partial<AdminUser>): AdminUser => ({ id: 'a1', email: 'ona@logitera.lt', roles: [], employeeId: null, employeeName: null, hasJoined: true, isLockedOut: false, ...part });
const person = (part: Partial<Employee>) => ({ id: 1, email: 'Ona@logitera.lt', hasAccount: false, ...part }) as Employee;

describe('people to invite', () => {
  const ona = person({ isActive: true });
  it.each([
    ['without an account', ona, [], 1],
    ['invited, but without a password', ona, [account({ employeeId: 1, roles: ['Employee'], hasJoined: false })], 1],
    ['with a password', ona, [account({ employeeId: 1, roles: ['Employee'] })], 0],
    ['registered and waiting for rights', ona, [account({})], 0], // they need rights and not an invitation
    ['no longer working', person({ isActive: false }), [], 0],
  ])('%s', (_, who, accounts, expected) => {
    expect(notJoined([who], accounts)).toHaveLength(expected);
  });
});

describe('a person and their account', () => {
  it('are brought together by the email, whatever the letters', () => {
    expect(accountOf(person({}), [account({})])?.id).toBe('a1');
    expect(personOf(account({}), [person({})])?.id).toBe(1);
  });

  it('a linked account wins over one with the same email', () => {
    const linked = account({ id: 'a2', email: 'old@logitera.lt', employeeId: 1 });
    expect(accountOf(person({}), [account({}), linked])?.id).toBe('a2');
  });

  // Otherwise registering with somebody's email would look like a second account of that person
  it('an account of somebody else is never offered', () => {
    expect(accountOf(person({}), [account({ employeeId: 7 })])).toBeUndefined();
    expect(personOf(account({}), [person({ hasAccount: true })])).toBeUndefined();
  });

  it('waits until it is linked and has a right', () => {
    expect(isWaiting(account({}))).toBe(true);
    expect(isWaiting(account({ employeeId: 1 }))).toBe(true);
    expect(isWaiting(account({ employeeId: 1, roles: ['Employee'] }))).toBe(false);
  });
});
