import { phoneFiles } from '@/testing/fileSystemMock';

import { sampleReceipt } from './sampleReceipt';

jest.mock('expo-file-system', () => jest.requireActual<typeof import('../testing/fileSystemMock')>('../testing/fileSystemMock').fileSystemMock);

const answer = jest.fn<Promise<Response>, [string]>();
const realFetch = globalThis.fetch;
beforeEach(() => {
  phoneFiles.clear();
  globalThis.fetch = answer as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('a sample receipt', () => {
  it('is another one each time, and both are on the phone', async () => {
    answer.mockImplementation((url) => Promise.resolve(new Response(`picture of ${url.split('/').pop()}`)));
    const first = await sampleReceipt();
    const second = await sampleReceipt();
    expect(first).not.toBe(second);
    expect(phoneFiles.get(first)).toBe('picture of fuel.jpg');
    expect(phoneFiles.get(second)).toBe('picture of meal.jpg');
  });

  it('is not taken when the page has not given it', async () => {
    answer.mockResolvedValue(new Response('Not found', { status: 404 }));
    await expect(sampleReceipt()).rejects.toThrow('404');
    expect(phoneFiles.size).toBe(0);
  });
});
