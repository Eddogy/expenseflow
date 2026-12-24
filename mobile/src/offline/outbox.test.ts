// The fake fetch is imported first, before the client.
import { callsTo, jsonResponse, resetFetchMock, route } from '../testing/fetchMock';
import { phoneFiles } from '../testing/fileSystemMock';
import type { ExpenseRequest } from '@/api/types';
import { uploadReceipt } from '@/api/upload';
import { ApiError, NetworkError } from '@/api/errors';

import { clearOutbox, keepForLater, removeWaiting, sendWaiting, waitingExpenses } from './outbox';

jest.mock('expo-file-system', () => jest.requireActual<typeof import('../testing/fileSystemMock')>('../testing/fileSystemMock').fileSystemMock);
jest.mock('expo-secure-store', () => ({ getItem: () => null, getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
jest.mock('@/api/upload', () => ({ uploadReceipt: jest.fn() }));

const upload = jest.mocked(uploadReceipt);
const CREATE = 'POST /api/v1/expenses';

const request: ExpenseRequest = {
  vendorId: 3,
  projectId: 2,
  expenseDate: '2026-12-20',
  amount: 12.4,
  vatRate: 21,
  vatAmount: null,
  category: 'Meals',
  documentType: 'CashReceipt',
  buyerNamed: false,
  companyCard: false,
  description: 'Lunch on the road',
  participants: null,
  receiptNumber: '0412',
};
const lunch = { request, vendorName: 'Bistro', photo: null, createdId: null };

beforeEach(async () => {
  clearOutbox();
  phoneFiles.clear();
  phoneFiles.set('cache/photo.jpg', 'the photo');
  upload.mockReset().mockResolvedValue({} as never);
  await resetFetchMock();
});

describe('expenses without a connection', () => {
  it('wait in a file with their photo, which is moved out of the cache', () => {
    keepForLater({ ...lunch, photo: { uri: 'cache/photo.jpg', recognition: null } });
    const kept = waitingExpenses()[0];
    expect(kept?.photo?.uri).toMatch(/^document\/outbox\//);
    expect(phoneFiles.get(kept?.photo?.uri ?? '')).toBe('the photo');
    expect(phoneFiles.get('document/outbox/expenses.json')).toContain('Lunch on the road');
  });

  it('are sent with the photo and then leave nothing on the phone', async () => {
    keepForLater({ ...lunch, photo: { uri: 'cache/photo.jpg', recognition: null } });
    route(CREATE, () => jsonResponse({ id: 91 }, 201));

    expect(await sendWaiting()).toEqual({ sent: 1, withoutPhoto: [] });
    expect(upload).toHaveBeenCalledWith(91, expect.objectContaining({ recognition: null }));
    expect(waitingExpenses()).toEqual([]);
    expect([...phoneFiles.keys()].filter((name) => name.endsWith('.jpg'))).toEqual(['cache/photo.jpg']);
  });

  it('stay when there is still no connection', async () => {
    keepForLater(lunch);
    route(CREATE, () => {
      throw new TypeError('Network request failed');
    });
    expect((await sendWaiting()).sent).toBe(0);
    expect(waitingExpenses()).toHaveLength(1);
    expect(waitingExpenses()[0]?.problem).toBeNull();
  });

  it('are created only once, even if the photo fails the first time', async () => {
    keepForLater({ ...lunch, photo: { uri: 'cache/photo.jpg', recognition: null } });
    route(CREATE, () => jsonResponse({ id: 91 }, 201));
    upload.mockRejectedValueOnce(new NetworkError());

    expect((await sendWaiting()).sent).toBe(0);
    expect(waitingExpenses()[0]?.createdId).toBe(91);
    expect((await sendWaiting()).sent).toBe(1);
    expect(callsTo(CREATE)).toHaveLength(1);
  });

  it('are recognised when the server had saved them but the answer got lost', async () => {
    keepForLater(lunch);
    route(CREATE, () => jsonResponse({ detail: 'The same expense is already registered (no. 91).' }, 409));
    route('GET /api/v1/expenses', () => jsonResponse({ items: [{ ...request, id: 91 }], page: 1, pageSize: 20, totalCount: 1 }));

    expect((await sendWaiting()).sent).toBe(1);
    expect(waitingExpenses()).toEqual([]);
  });

  it('wait for the person when the server refuses them, and are not sent again by themselves', async () => {
    keepForLater(lunch);
    route(CREATE, () => jsonResponse({ title: 'Wrong', errors: { projectId: ['The project is closed.'] } }, 400));

    await sendWaiting();
    expect(waitingExpenses()[0]?.problem).toContain('The project is closed.');
    await sendWaiting();
    expect(callsTo(CREATE)).toHaveLength(1);
  });

  it('are sent without a photo that the server does not accept, and we say so', async () => {
    keepForLater({ ...lunch, photo: { uri: 'cache/photo.jpg', recognition: null } });
    route(CREATE, () => jsonResponse({ id: 91 }, 201));
    upload.mockRejectedValueOnce(new ApiError(400, 'Not a picture.'));
    expect(await sendWaiting()).toEqual({ sent: 1, withoutPhoto: [91] });
  });

  it('can be removed by the person', () => {
    keepForLater(lunch);
    removeWaiting(waitingExpenses()[0]?.key ?? '');
    expect(waitingExpenses()).toEqual([]);
  });
});
