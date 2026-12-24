import { clearTokens, getRefreshToken, onSessionChange, saveTokens } from './session';

const mockStore = new Map<string, string>();
const mockLater = () => new Promise((resolve) => setTimeout(resolve, 5)); // the real storage does not answer at once either
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: (key: string) => mockLater().then(() => mockStore.delete(key)),
}));

it('while the token is being deleted, nobody else can pick it up', async () => {
  await saveTokens({ accessToken: 'a', refreshToken: 'old', expiresIn: 900 } as Parameters<typeof saveTokens>[0]);
  expect(await getRefreshToken()).toBe('old');

  // The sign-in screen opens at once, and its first request asks for the token
  const asked: Promise<string | null>[] = [];
  onSessionChange(() => asked.push(getRefreshToken()));
  expect(await clearTokens()).toBe('old'); // signing out still gets it, to revoke it on the server
  expect(await Promise.all(asked)).toEqual([null]);
});
