import { checkEmail, checkIban, checkPhone, personFormFrom, toPersonRequest } from './personForm';

describe('the data of a person', () => {
  it('go to the server without spaces, and empty fields as nothing', () => {
    const request = toPersonRequest({ ...personFormFrom(undefined), firstName: ' Ona ', email: 'Ona@Firma.LT ', iban: 'lt12 1000 0111 0100 1000', managerId: '4' });
    expect(request).toMatchObject({ firstName: 'Ona', email: 'ona@firma.lt', iban: 'LT121000011101001000', phone: null, hireDate: null, managerId: 4 });
  });

  it('accept an account with the right check digits, written in groups or not', () => {
    expect(checkIban('LT12 1000 0111 0100 1000')).toBe(true);
    expect(checkIban('')).toBe(true); // it can be added later
  });

  it('say what is wrong', () => {
    expect(checkIban('LT13 1000 0111 0100 1000')).toMatch(/check digits/);
    expect(checkIban('EE12')).toMatch(/LT and 18 digits/);
    expect(checkPhone('861234567')).toMatch(/\+370/);
    expect(checkEmail('ona@firma')).toMatch(/not valid/);
  });
});
