import { addressesToTry } from './serverAddress';

describe('addressesToTry', () => {
  it.each([
    ['expenses.company.lt', 'https://expenses.company.lt'],
    [' https://Expenses.Company.lt/ ', 'https://expenses.company.lt'],
    ['https://expenses.company.lt/login?next=%2F', 'https://expenses.company.lt'],
    ['expenses.company.lt:8443', 'https://expenses.company.lt:8443'],
    ['išlaidos.įmonė.lt', 'https://išlaidos.įmonė.lt'],
  ])('%s → %s', (typed, address) => {
    expect(addressesToTry(typed)).toEqual([address]);
  });

  it('never uses http:// on the internet, even when it was typed', () => {
    expect(addressesToTry('http://expenses.company.lt')).toEqual(['https://expenses.company.lt']);
    expect(addressesToTry('http://8.8.8.8:8080')).toEqual(['https://8.8.8.8:8080']);
    expect(addressesToTry('http://10.company.lt')).toEqual(['https://10.company.lt']);
  });

  it('inside a home or an office tries https first and then http', () => {
    expect(addressesToTry('192.168.1.20:8080')).toEqual(['https://192.168.1.20:8080', 'http://192.168.1.20:8080']);
    expect(addressesToTry('http://10.0.2.2:8080/')).toEqual(['http://10.0.2.2:8080']);
    expect(addressesToTry('server.local')).toEqual(['https://server.local', 'http://server.local']);
    expect(addressesToTry('172.32.0.1')).toEqual(['https://172.32.0.1']); // just outside the private range
  });

  it.each(['', '   ', 'name@company.lt', 'two words', 'ftp://company.lt', '...', 'https://'])('"%s" is not an address', (typed) => {
    expect(addressesToTry(typed)).toEqual([]);
  });
});
