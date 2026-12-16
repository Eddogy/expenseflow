// Demo serverio bandymai: išlaidos kelias Pateikta → Atmesta → pataisyta → Pateikta → Patvirtinta be tinklo.
// AsyncStorage bandymuose pakeistas atminties versija (package.json → jest.moduleNameMapper).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { setDemoRole } from './demoMode';
import { addDemoReceipt, handleDemoRequest, STORAGE_KEY } from './demoServer';

const BASE = 'https://demo.local';

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  return handleDemoRequest(new Request(`${BASE}${path}`, init));
}

const newExpense = {
  vendorId: 1,
  projectId: 1,
  expenseDate: '2026-01-02',
  amount: 12.1,
  vatRate: 21,
  vatAmount: null,
  category: 'Degalai',
  documentType: 'KasosKvitas',
  description: 'Degalai',
  participants: null,
  receiptNumber: 'AB-123',
};

beforeEach(async () => {
  await AsyncStorage.clear();
  setDemoRole('employee');
});

test('darbuotojas mato tik savo išlaidas (pavyzdinės įrašomos į AsyncStorage)', async () => {
  const response = await call('GET', '/api/v1/expenses?page=1&pageSize=20');
  const page = (await response.json()) as { items: { id: number }[]; totalCount: number };
  expect(response.status).toBe(200);
  expect(page.totalCount).toBe(5);
  expect(await AsyncStorage.getItem(STORAGE_KEY)).not.toBeNull();
});

test('nauja išlaida pateikiama, PVM apskaičiuojamas iš sumos', async () => {
  const response = await call('POST', '/api/v1/expenses', newExpense);
  const created = (await response.json()) as { id: number; status: string; vatAmount: number };
  expect(response.status).toBe(201);
  expect(created).toMatchObject({ id: 8, status: 'Pateikta', vatAmount: 2.1 });
});

test('tuščias aprašymas atmetamas su klaidos tekstu', async () => {
  const response = await call('POST', '/api/v1/expenses', { ...newExpense, description: '  ' });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ detail: 'Aprašymas privalomas.' });
});

test('vadovė atmeta tik su priežastimi, darbuotojas pataiso, vadovė patvirtina', async () => {
  await call('POST', '/api/v1/expenses', newExpense);
  setDemoRole('manager');
  expect((await call('POST', '/api/v1/approvals/8/reject', { comment: '', rowVersion: '' })).status).toBe(400);
  expect((await call('POST', '/api/v1/approvals/8/reject', { comment: 'Pridėkite čekį.', rowVersion: '' })).status).toBe(204);

  setDemoRole('employee');
  const fixed = await call('PUT', '/api/v1/expenses/8', { expense: { ...newExpense, description: 'Degalai kelionei' }, rowVersion: '' });
  expect(await fixed.json()).toMatchObject({ status: 'Pateikta', description: 'Degalai kelionei' });

  setDemoRole('manager');
  // Be dokumento patvirtinti negalima (kaip serveryje).
  expect((await call('POST', '/api/v1/approvals/8/approve', { comment: null, rowVersion: '' })).status).toBe(409);
  // Pavyzdinė #1 turi čekį – ją patvirtinti galima.
  expect((await call('POST', '/api/v1/approvals/1/approve', { comment: null, rowVersion: '' })).status).toBe(204);
  const details = (await (await call('GET', '/api/v1/expenses/1')).json()) as { status: string; permissions: { canApprove: boolean } };
  expect(details).toMatchObject({ status: 'Patvirtinta', permissions: { canApprove: false } });
});

test('darbuotojas negali tvirtinti ir keisti apmokėtos išlaidos', async () => {
  expect((await call('GET', '/api/v1/approvals')).status).toBe(403);
  expect((await call('DELETE', '/api/v1/expenses/4')).status).toBe(409);
});

test('čekis gauna aiškų vardą ir atpažinimo duomenis', async () => {
  await call('POST', '/api/v1/expenses', newExpense);
  const photo = { uri: 'file:///cache/3f2a9c.jpg', recognition: { amount: 12.1, date: null, vendor: 'Circle K', status: 'Atpazinta' as const } };
  const first = await addDemoReceipt(8, photo);
  const second = await addDemoReceipt(8, photo);
  expect(first).toMatchObject({ fileName: 'cekis_8.jpg', recognizedAmount: 12.1, recognitionStatus: 'Atpazinta' });
  expect(second.fileName).toBe('cekis_8_2.jpg');
});
