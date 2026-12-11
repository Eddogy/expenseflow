import { resolveApiBaseUrl } from './apiUrl';

describe('resolveApiBaseUrl', () => {
  it('nuima „/“ gale, kad nebūtų „//api“', () => {
    expect(resolveApiBaseUrl('http://10.0.2.2:8080/', true)).toBe('http://10.0.2.2:8080');
    expect(resolveApiBaseUrl(' https://api.expenseflow.lt// ', false)).toBe('https://api.expenseflow.lt');
  });

  it('kūrimo versijoje be adreso – localhost:8080', () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe('http://localhost:8080');
  });

  it('laidos versijoje be adreso ar su http:// – aiški klaida', () => {
    expect(() => resolveApiBaseUrl(undefined, false)).toThrow('EXPO_PUBLIC_API_URL nenurodytas');
    expect(() => resolveApiBaseUrl('http://api.expenseflow.lt', false)).toThrow('https://');
  });
});
