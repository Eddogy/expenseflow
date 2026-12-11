import { queryOptions } from '@tanstack/react-query';
import { backgroundHeaders } from '../lib/activity.ts';
import { api, unwrap } from './client.ts';

// Visos GET užklausos ir jų talpyklos raktai (TanStack Query).

/** Visi pardavėjai; paieška ir filtras – naršyklėje. */
export const vendorsQuery = () => queryOptions({ queryKey: ['vendors'], queryFn: () => unwrap(api.GET('/api/v1/vendors')) });

export const vendorQuery = (id: number) =>
  queryOptions({
    queryKey: ['vendor', id],
    queryFn: () => unwrap(api.GET('/api/v1/vendors/{id}', { params: { path: { id } } })),
  });

/**
 * „Visos išlaidos“ (JOIN per keturias lenteles). Serveris moka filtruoti ir puslapiuoti,
 * bet nedidelis sąrašas paimamas visas ir filtruojamas naršyklėje.
 */
export const allExpensesQuery = () =>
  queryOptions({
    queryKey: ['expenses', 'all'],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/all', { params: { query: { PageSize: 1000 } } })),
  });

/** Visi projektai su biudžeto panaudojimu (R6). */
export const projectsQuery = () => queryOptions({ queryKey: ['projects'], queryFn: () => unwrap(api.GET('/api/v1/projects')) });

export const projectQuery = (id: number) =>
  queryOptions({
    queryKey: ['project', id],
    queryFn: () => unwrap(api.GET('/api/v1/projects/{id}', { params: { path: { id } } })),
  });

/** Visi darbuotojai (su vadovo vardu ir išlaidų skaičiumi). */
export const employeesQuery = () => queryOptions({ queryKey: ['employees'], queryFn: () => unwrap(api.GET('/api/v1/employees')) });

/** Paskyros su vaidmenimis ir susietu darbuotoju (P17, tik administratorius). */
export const adminUsersQuery = () => queryOptions({ queryKey: ['admin-users'], queryFn: () => unwrap(api.GET('/api/v1/admin/users')) });

/** Vadovai, kuriuos galima paskirti projekto atsakingu (buhalterio forma; pilno darbuotojų sąrašo jis nemato). */
export const projectManagersQuery = () => queryOptions({ queryKey: ['project-managers'], queryFn: () => unwrap(api.GET('/api/v1/projects/managers')) });

/** „Mano išlaidos“: tik prisijungusio žmogaus; filtruojama naršyklėje. */
export const myExpensesQuery = () =>
  queryOptions({
    queryKey: ['expenses', 'mine'],
    queryFn: () => unwrap(api.GET('/api/v1/expenses', { params: { query: { pageSize: 1000 } } })),
  });

/** Vienos išlaidos peržiūra su serverio apskaičiuotomis teisėmis (permissions). */
export const expenseQuery = (id: number) =>
  queryOptions({
    queryKey: ['expense', id],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/{id}', { params: { path: { id } } })),
  });

/** Naujos išlaidos formos sąrašai: aktyvūs pardavėjai ir projektai be biudžetų (R16). */
export const expenseFormLookupsQuery = () =>
  queryOptions({ queryKey: ['lookups', 'expense-form'], queryFn: () => unwrap(api.GET('/api/v1/lookups/expense-form')) });

/** Vadovo tvirtinimo eilė su įspėjimais (R5c, R6, R14), kuriuos apskaičiuoja serveris. */
export const approvalQueueQuery = () =>
  queryOptions({ queryKey: ['approvals'], queryFn: () => unwrap(api.GET('/api/v1/approvals')) });

/** Patvirtintos išlaidos, laukiančios apmokėjimo (buhalteriui ir direktoriui). IBAN: buhalteriui pilnas, direktoriui maskuotas. */
export const paymentsQuery = () =>
  queryOptions({ queryKey: ['payments'], queryFn: () => unwrap(api.GET('/api/v1/payments')) });

/** Skyriaus suvestinė (P10): vadovo pavaldinių išlaidos pagal darbuotoją ir mėnesį; sumuoja serveris (GROUP BY). */
export const departmentReportQuery = (year: number) =>
  queryOptions({
    queryKey: ['reports', 'department', year],
    queryFn: () => unwrap(api.GET('/api/v1/reports/department', { params: { query: { year } } })),
  });

/** Mėnesio ataskaita (P15, tik buhalteris): patvirtintos ir apmokėtos išlaidos, suvestinė pagal skyrius, atskaitomas PVM. */
export const monthlyReportQuery = (year: number, month: number) =>
  queryOptions({
    queryKey: ['reports', 'monthly', year, month],
    queryFn: () => unwrap(api.GET('/api/v1/reports/monthly', { params: { query: { year, month } } })),
  });

/**
 * Pradžia, varpelis ir meniu skaičiai – vienas atsakymas, todėl skaičiai visur sutampa.
 * Atnaujinama kas minutę; be naudotojo veiklos užklausa foninė ir sesijos nepratęsia.
 */
export const dashboardQuery = () =>
  queryOptions({
    queryKey: ['dashboard'],
    queryFn: () => unwrap(api.GET('/api/v1/dashboard', { headers: backgroundHeaders() })),
    refetchInterval: 60_000,
  });

/** „Mano duomenys“: tik prisijungusio žmogaus paskyra, kortelė ir išlaidos. */
export const myDataQuery = () => queryOptions({ queryKey: ['my-data'], queryFn: () => unwrap(api.GET('/api/v1/me/data')) });

/** Audito žurnalas (tik skaitymas): filtrus ir puslapį pritaiko serveris. */
export interface AuditParams {
  from?: string;
  to?: string;
  userId?: string;
  action?: string;
  page: number;
  pageSize: number;
}
export const auditQuery = (p: AuditParams) =>
  queryOptions({
    queryKey: ['audit', p],
    queryFn: () => unwrap(api.GET('/api/v1/audit', { params: { query: p } })),
  });

/** Naudotojai, palikę audito įrašų (filtro „Naudotojas“ sąrašui). */
export const auditUsersQuery = () =>
  queryOptions({ queryKey: ['audit-users'], queryFn: () => unwrap(api.GET('/api/v1/audit/users')) });

/** Naujausios išlaidos, susietos su pardavėju arba projektu (jų peržiūros puslapiuose; tik buhalteris ir administratorius). */
export const linkedExpensesQuery = (by: 'vendorId' | 'projectId', id: number) =>
  queryOptions({
    queryKey: ['expenses', 'linked', by, id],
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/expenses/all', {
          params: { query: { ...(by === 'vendorId' ? { VendorId: id } : { ProjectId: id }), Sort: 'date_desc', PageSize: 10 } },
        }),
      ),
  });
