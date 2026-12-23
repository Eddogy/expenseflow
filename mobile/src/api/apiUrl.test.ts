import { resolveApiBaseUrl } from './apiUrl';

describe('resolveApiBaseUrl', () => {
  it('removes "/" at the end, so there is no "//api"', () => {
    expect(resolveApiBaseUrl('http://10.0.2.2:8080/', true)).toBe('http://10.0.2.2:8080');
    expect(resolveApiBaseUrl(' https://api.example.com// ', false)).toBe('https://api.example.com');
  });

  it('without an address the development version uses localhost:8080', () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe('http://localhost:8080');
  });

  it('the release version without an address or with http:// stops with a clear error', () => {
    expect(() => resolveApiBaseUrl(undefined, false)).toThrow('EXPO_PUBLIC_API_URL is not set');
    expect(() => resolveApiBaseUrl('http://api.example.com', false)).toThrow('https://');
  });
});
