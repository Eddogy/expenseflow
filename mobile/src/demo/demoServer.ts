// Demo serveris telefone: atsako į tas pačias API užklausas kaip tikras serveris, bet duomenis laiko AsyncStorage.
// Ekranai nieko nežino apie demo režimą – jie siunčia įprastas užklausas, o client.ts jas nukreipia čia.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { components } from '@/api/schema';
import type { ExpenseDetails, ExpenseListItem, ExpenseStatus, ReceiptDto } from '@/api/types';
import type { ReceiptPhoto } from '@/api/upload';
import { todayLt } from '@/lib/format';

import { createSampleExpenses, EMPLOYEE, LOOKUPS, MANAGER, PROJECTS, VENDORS, vatFromGross, type StoredExpense } from './demoData';
import { demoRole, type DemoRole } from './demoMode';

type Schemas = components['schemas'];

/** Raktas AsyncStorage: visos išlaidos vienu JSON masyvu. */
export const STORAGE_KEY = 'EXPENSES';

/** Visos išlaidos iš telefono atminties; pirmą kartą – pavyzdinės (ir iškart įrašomos). */
export async function loadExpenses(): Promise<StoredExpense[]> {
  const json = await AsyncStorage.getItem(STORAGE_KEY);
  if (json) return JSON.parse(json) as StoredExpense[];
  const sample = createSampleExpenses(todayLt());
  await saveExpenses(sample);
  return sample;
}

/** AsyncStorage saugo tik tekstą, todėl visą masyvą įrašome iš naujo kaip JSON. */
async function saveExpenses(expenses: StoredExpense[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

/** Pradėti iš naujo: ištrina telefone įrašytas išlaidas, kitą kartą vėl bus pavyzdinės. */
export async function resetDemoData(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Klaida tokiu pat pavidalu kaip serverio ProblemDetails – programėlė parodo `detail` tekstą. */
function problem(status: number, detail: string): Response {
  return json(status, { title: detail, status, detail });
}

function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** Darbuotojas mato tik savo išlaidas, vadovė – visas. */
function canSee(role: DemoRole, e: StoredExpense): boolean {
  return role === 'manager' || e.employeeId === EMPLOYEE.id;
}

/** Taisyti ir trinti galima tik savo išlaidą, kol jos dar nepatvirtino (Pateikta) arba kai ji atmesta. */
function isEditable(role: DemoRole, e: StoredExpense): boolean {
  return role === 'employee' && e.employeeId === EMPLOYEE.id && (e.status === 'Pateikta' || e.status === 'Atmesta');
}

function withPermissions(role: DemoRole, e: StoredExpense): ExpenseDetails {
  const editable = isEditable(role, e);
  return {
    ...e,
    permissions: { canEdit: editable, canDelete: editable, canApprove: role === 'manager' && e.status === 'Pateikta', canPay: false, canViewReceipts: true },
  };
}

function toListItem(e: StoredExpense): ExpenseListItem {
  return {
    id: e.id,
    expenseDate: e.expenseDate,
    vendorId: e.vendorId,
    vendorName: e.vendorName,
    projectId: e.projectId,
    projectCode: e.projectCode,
    projectName: e.projectName,
    category: e.category,
    amount: e.amount,
    vatAmount: e.vatAmount,
    status: e.status,
    receiptCount: e.receipts.length,
    description: e.description,
    receiptNumber: e.receiptNumber,
  };
}

/** Naujausios viršuje: pagal datą, o tos pačios dienos – pagal numerį. */
function newestFirst(a: StoredExpense, b: StoredExpense): number {
  return b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id;
}

/** Užpildo išlaidos laukus iš formos; grąžina klaidos tekstą, jei duomenys netinka. */
function applyRequest(target: StoredExpense, r: Schemas['ExpenseRequest']): string | null {
  const vendor = VENDORS.find((v) => v.id === r.vendorId);
  const project = PROJECTS.find((p) => p.id === r.projectId);
  if (!vendor) return 'Pasirinkite pardavėją.';
  if (!project) return 'Pasirinkite projektą.';
  if (!(r.amount > 0)) return 'Suma turi būti didesnė už 0.';
  if (!r.description.trim()) return 'Aprašymas privalomas.';
  if (!r.receiptNumber.trim()) return 'Dokumento numeris privalomas.';
  if (r.expenseDate > todayLt()) return 'Išlaidos data negali būti ateityje.';

  Object.assign(target, {
    vendorId: vendor.id,
    vendorName: vendor.name,
    vendorVatCode: vendor.vatCode,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    expenseDate: r.expenseDate,
    amount: r.amount,
    vatRate: r.vatRate,
    // PVM sumą žmogus gali pataisyti; nepataisius – apskaičiuojame iš sumos.
    vatAmount: r.vatAmount ?? vatFromGross(r.amount, r.vatRate),
    category: r.category,
    documentType: r.documentType,
    description: r.description.trim(),
    participants: r.participants?.trim() || null,
    receiptNumber: r.receiptNumber.trim(),
  });
  return null;
}

/** Tuščia nauja išlaida (laukus užpildo applyRequest). */
function blankExpense(id: number): StoredExpense {
  const now = new Date().toISOString();
  return {
    id,
    employeeId: EMPLOYEE.id,
    employeeName: EMPLOYEE.name,
    vendorId: 0,
    vendorName: '',
    vendorVatCode: '',
    projectId: 0,
    projectCode: '',
    projectName: '',
    expenseDate: todayLt(),
    amount: 0,
    vatRate: 21,
    vatAmount: 0,
    category: 'Kita',
    documentType: 'KasosKvitas',
    description: '',
    participants: null,
    receiptNumber: '',
    status: 'Pateikta',
    createdAt: now,
    updatedAt: null,
    paidAt: null,
    paymentReference: null,
    paidByName: null,
    receipts: [],
    approvals: [],
    rowVersion: 'AAAAAAAAB9E=',
  };
}

/** Užklausos kūnas kaip objektas (JSON); tuščias – null. */
async function readBody<T>(request: Request): Promise<T | null> {
  const text = await request.text();
  return text ? (JSON.parse(text) as T) : null;
}

/** Užklausos parametrai iš adreso („?page=2&pageSize=20“). URL klasė React Native'e veikia ne pilnai, todėl skaidome patys. */
function queryParams(query: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key) result[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  return result;
}

/** Atsakymas į API užklausą demo režime (vietoj tinklo). */
export async function handleDemoRequest(request: Request): Promise<Response> {
  const role = demoRole();
  if (!role) return problem(401, 'Demo sesija baigėsi – prisijunkite iš naujo.');
  // Adresas be serverio dalies: „https://.../api/v1/expenses?page=1“ → „/api/v1/expenses“ ir „page=1“.
  const [path = '', query = ''] = request.url.replace(/^[a-z]+:\/\/[^/]+/i, '').split('?');
  const method = request.method.toUpperCase();
  const expenses = await loadExpenses();

  if (method === 'GET' && path === '/api/v1/lookups/expense-form') return json(200, LOOKUPS);
  if (method === 'GET' && path === '/api/v1/dashboard') return json(200, dashboard(role, expenses));

  if (path === '/api/v1/expenses') {
    if (method === 'GET') {
      const params = queryParams(query);
      const page = Math.max(1, Number(params.page) || 1);
      const pageSize = Math.max(1, Number(params.pageSize) || 20);
      const mine = expenses.filter((e) => e.employeeId === EMPLOYEE.id).sort(newestFirst);
      const items = mine.slice((page - 1) * pageSize, page * pageSize).map(toListItem);
      return json(200, { items, totalCount: mine.length, page, pageSize });
    }
    if (method === 'POST') {
      if (role !== 'employee') return problem(403, 'Išlaidas teikia darbuotojas.');
      const body = await readBody<Schemas['ExpenseRequest']>(request);
      if (!body) return problem(400, 'Užpildykite formą.');
      const created = blankExpense(Math.max(0, ...expenses.map((e) => e.id)) + 1);
      const error = applyRequest(created, body);
      if (error) return problem(400, error);
      await saveExpenses([...expenses, created]);
      return json(201, withPermissions(role, created));
    }
  }

  const one = /^\/api\/v1\/expenses\/(\d+)$/.exec(path);
  if (one) {
    const expense = expenses.find((e) => e.id === Number(one[1]));
    if (!expense || !canSee(role, expense)) return problem(404, 'Išlaida nerasta.');
    if (method === 'GET') return json(200, withPermissions(role, expense));
    if (!isEditable(role, expense)) return problem(409, 'Patvirtintos ar apmokėtos išlaidos keisti nebegalima.');
    if (method === 'DELETE') {
      await saveExpenses(expenses.filter((e) => e !== expense));
      return noContent();
    }
    if (method === 'PUT') {
      const body = await readBody<Schemas['UpdateExpenseRequest']>(request);
      if (!body) return problem(400, 'Užpildykite formą.');
      const error = applyRequest(expense, body.expense);
      if (error) return problem(400, error);
      // Pataisyta atmesta išlaida vėl keliauja vadovei (būsenų kelias: Atmesta → Pateikta).
      expense.status = 'Pateikta';
      expense.updatedAt = new Date().toISOString();
      await saveExpenses(expenses);
      return json(200, withPermissions(role, expense));
    }
  }

  if (method === 'GET' && path === '/api/v1/approvals') {
    if (role !== 'manager') return problem(403, 'Tvirtinti gali tik vadovas.');
    const waiting = expenses.filter((e) => e.status === 'Pateikta').sort((a, b) => a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id);
    return json(200, waiting.map(toQueueItem));
  }

  const decision = /^\/api\/v1\/approvals\/(\d+)\/(approve|reject)$/.exec(path);
  if (method === 'POST' && decision) {
    if (role !== 'manager') return problem(403, 'Tvirtinti gali tik vadovas.');
    const expense = expenses.find((e) => e.id === Number(decision[1]));
    if (!expense) return problem(404, 'Išlaida nerasta.');
    if (expense.status !== 'Pateikta') return problem(409, 'Dėl šios išlaidos jau nuspręsta.');
    const body = await readBody<{ comment: string | null }>(request);
    const comment = body?.comment?.trim() || null;
    const approve = decision[2] === 'approve';
    if (approve && expense.receipts.length === 0) return problem(409, 'Be dokumento patvirtinti negalima – atmeskite ir paprašykite pridėti.');
    if (!approve && !comment) return problem(400, 'Atmetant būtina parašyti priežastį.');
    const nextStatus: ExpenseStatus = approve ? 'Patvirtinta' : 'Atmesta';
    expense.status = nextStatus;
    expense.approvals = [
      ...expense.approvals,
      { id: Date.now(), approverName: MANAGER.name, decision: approve ? 'Patvirtinta' : 'Atmesta', comment, decidedAt: new Date().toISOString() },
    ];
    await saveExpenses(expenses);
    return noContent();
  }

  return problem(404, 'Demo režime šis veiksmas nepasiekiamas.');
}

function toQueueItem(e: StoredExpense): Schemas['ApprovalQueueItem'] {
  return {
    id: e.id,
    expenseDate: e.expenseDate,
    employeeId: e.employeeId,
    employeeName: e.employeeName,
    vendorName: e.vendorName,
    projectCode: e.projectCode,
    category: e.category,
    amount: e.amount,
    receiptCount: e.receipts.length,
    warnings: [],
    rowVersion: e.rowVersion,
  };
}

/** Pradžios suvestinė: sumos ir kiekiai pagal būsenas. */
function dashboard(role: DemoRole, expenses: StoredExpense[]): Schemas['DashboardDto'] {
  const mine = expenses.filter((e) => e.employeeId === EMPLOYEE.id);
  const statuses: ExpenseStatus[] = ['Pateikta', 'Patvirtinta', 'Atmesta', 'Apmoketa'];
  const myExpenses = statuses.map((status) => {
    const list = mine.filter((e) => e.status === status);
    return { status, count: list.length, sum: Math.round(list.reduce((acc, e) => acc + e.amount, 0) * 100) / 100 };
  });
  const waiting = expenses.filter((e) => e.status === 'Pateikta').length;
  return {
    displayName: role === 'manager' ? MANAGER.name : EMPLOYEE.name,
    myExpenses,
    recentExpenses: [],
    attention: [],
    counts: { toFix: mine.filter((e) => e.status === 'Atmesta').length, approvals: role === 'manager' ? waiting : 0, payments: 0, pendingAccounts: 0 },
    manager: role === 'manager' ? { pendingApprovals: waiting, withWarnings: 0, months: [] } : null,
    accountant: null,
    admin: null,
  };
}

/** Čekio nuotrauka demo režime: įrašome tik apie ją (pati nuotrauka lieka telefono galerijoje). */
export async function addDemoReceipt(expenseId: number, photo: ReceiptPhoto): Promise<ReceiptDto> {
  const expenses = await loadExpenses();
  const expense = expenses.find((e) => e.id === expenseId);
  if (!expense) throw new Error('Išlaida nerasta.');
  const r = photo.recognition;
  const receipt: ReceiptDto = {
    id: Date.now(),
    // Aiškus vardas vietoj telefono sugeneruoto kodo (pvz., „cekis_8.jpg“, antras – „cekis_8_2.jpg“).
    fileName: expense.receipts.length === 0 ? `cekis_${expenseId}.jpg` : `cekis_${expenseId}_${expense.receipts.length + 1}.jpg`,
    contentType: 'image/jpeg',
    fileSize: 0,
    uploadedAt: new Date().toISOString(),
    recognizedAmount: r?.amount ?? null,
    recognizedDate: r?.date ?? null,
    recognizedVendor: r?.vendor ?? null,
    recognitionStatus: r?.status ?? 'Neapdorota',
  };
  expense.receipts = [...expense.receipts, receipt];
  await saveExpenses(expenses);
  return receipt;
}
