import { queryOptions, skipToken } from '@tanstack/react-query';
import { api, unwrap } from './client.ts';
import type { TripDates } from './types.ts';

// All GET requests and their cache keys (TanStack Query).

/** Is the system still empty, and whose emails may register themselves? Asked before anybody signs in. */
export const setupQuery = () => queryOptions({ queryKey: ['setup'], queryFn: () => unwrap(api.GET('/api/v1/setup')), staleTime: 60_000 });

/** Our own company with its bank account (administrator only). */
export const companyQuery = () => queryOptions({ queryKey: ['company'], queryFn: () => unwrap(api.GET('/api/v1/company')) });

/** All vendors; search and filter work in the browser. */
export const vendorsQuery = () => queryOptions({ queryKey: ['vendors'], queryFn: () => unwrap(api.GET('/api/v1/vendors')) });

export const vendorQuery = (id: number) =>
  queryOptions({
    queryKey: ['vendor', id],
    queryFn: () => unwrap(api.GET('/api/v1/vendors/{id}', { params: { path: { id } } })),
  });

/**
 * "All expenses" (four tables joined). The server can filter and page,
 * but the list is not large, so it is loaded whole and filtered in the browser.
 */
export const allExpensesQuery = () =>
  queryOptions({
    queryKey: ['expenses', 'all'],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/all', { params: { query: { PageSize: 1000 } } })),
  });

/** All projects with the used part of the budget. */
export const projectsQuery = () => queryOptions({ queryKey: ['projects'], queryFn: () => unwrap(api.GET('/api/v1/projects')) });

export const projectQuery = (id: number) =>
  queryOptions({
    queryKey: ['project', id],
    queryFn: () => unwrap(api.GET('/api/v1/projects/{id}', { params: { path: { id } } })),
  });

/** All employees (with the manager's name and the number of expenses). */
export const employeesQuery = () => queryOptions({ queryKey: ['employees'], queryFn: () => unwrap(api.GET('/api/v1/employees')) });

/** Accounts with their roles and linked employee (administrator only). */
export const adminUsersQuery = () => queryOptions({ queryKey: ['admin-users'], queryFn: () => unwrap(api.GET('/api/v1/admin/users')) });

/** Managers who can be responsible for a project (for the accountant's form; the full list of employees is not shown to accountants). */
export const projectManagersQuery = () => queryOptions({ queryKey: ['project-managers'], queryFn: () => unwrap(api.GET('/api/v1/projects/managers')) });

/** "My expenses": only those of the signed-in person; filtered in the browser. */
export const myExpensesQuery = () =>
  queryOptions({
    queryKey: ['expenses', 'mine'],
    queryFn: () => unwrap(api.GET('/api/v1/expenses', { params: { query: { pageSize: 1000 } } })),
  });

/** One expense with the permissions calculated by the server. */
export const expenseQuery = (id: number) =>
  queryOptions({
    queryKey: ['expense', id],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/{id}', { params: { path: { id } } })),
  });

/** Lists for the new expense form: active vendors and projects, without budgets. */
export const expenseFormLookupsQuery = () =>
  queryOptions({ queryKey: ['lookups', 'expense-form'], queryFn: () => unwrap(api.GET('/api/v1/lookups/expense-form')) });

/** Countries with their official rates and the projects, for the form of a per diem. */
export const tripFormQuery = () => queryOptions({ queryKey: ['lookups', 'trip-form'], queryFn: () => unwrap(api.GET('/api/v1/trips/form')) });

/** The amount of a per diem while the form is being filled in; null – something is still missing. */
export const perDiemQuery = (dates: TripDates | null) =>
  queryOptions({
    queryKey: ['per-diem', dates],
    queryFn: dates === null ? skipToken : () => unwrap(api.GET('/api/v1/trips/per-diem', { params: { query: { CountryCode: dates.countryCode, From: dates.from, LeftAt: dates.leftAt, To: dates.to, BackAt: dates.backAt } } })),
    retry: false, // a wrong date does not become right
  });

/** The manager's approval queue with warnings (duplicate, budget, document) calculated by the server. */
export const approvalQueueQuery = () =>
  queryOptions({ queryKey: ['approvals'], queryFn: () => unwrap(api.GET('/api/v1/approvals')) });

/** Approved expenses waiting for payment (for the accountant and the director). The accountant sees the full IBAN, the director a masked one. */
export const paymentsQuery = () =>
  queryOptions({ queryKey: ['payments', 'list'], queryFn: () => unwrap(api.GET('/api/v1/payments')) });

/** The ways this person can pay (the bank, a file) and the orders that are not finished yet. */
export const paymentDeskQuery = () =>
  queryOptions({ queryKey: ['payments', 'desk'], queryFn: () => unwrap(api.GET('/api/v1/payments/orders')) });

/** One order. The server asks the bank about it first, so this is a POST: the answer may change the order. */
export const paymentOrderQuery = (id: number) =>
  queryOptions({ queryKey: ['payment-order', id], queryFn: () => unwrap(api.POST('/api/v1/payments/orders/{id}/check', { params: { path: { id } } })) });

/** The team report: expenses of the manager's team by employee and month; the server adds them up (GROUP BY). */
export const departmentReportQuery = (year: number) =>
  queryOptions({
    queryKey: ['reports', 'department', year],
    queryFn: () => unwrap(api.GET('/api/v1/reports/department', { params: { query: { year } } })),
  });

/** The monthly report (accountant only): approved and paid expenses, a summary by department and reclaimable VAT. */
export const monthlyReportQuery = (year: number, month: number) =>
  queryOptions({
    queryKey: ['reports', 'monthly', year, month],
    queryFn: () => unwrap(api.GET('/api/v1/reports/monthly', { params: { query: { year, month } } })),
  });

/** The 12 months of a year with their amounts: the accountant picks a month from them. */
export const reportYearQuery = (year: number) =>
  queryOptions({
    queryKey: ['reports', 'year', year],
    queryFn: () => unwrap(api.GET('/api/v1/reports/monthly/totals', { params: { query: { year } } })),
  });

/**
 * Home, the bell and the menu numbers come from one answer, so the numbers match everywhere.
 * Refreshed when the server says that something has changed (useLiveChanges), and every minute in case that connection is broken.
 */
export const dashboardQuery = () =>
  queryOptions({
    queryKey: ['dashboard'],
    queryFn: () => unwrap(api.GET('/api/v1/dashboard')),
    refetchInterval: 60_000,
  });

/** How long the money usually takes. The numbers come from the last 90 days, so once a visit is enough. */
export const waitingTimesQuery = () =>
  queryOptions({ queryKey: ['waiting-times'], queryFn: () => unwrap(api.GET('/api/v1/dashboard/waiting-times')), staleTime: Infinity });

/** "My data": the account, employee card and expenses of the signed-in person only. */
export const myDataQuery = () => queryOptions({ queryKey: ['my-data'], queryFn: () => unwrap(api.GET('/api/v1/me/data')) });

/** The audit log (read only): the server applies the filters and the page. */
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

/** The end of the log on the administrator's home page. */
export const latestChangesQuery = () => auditQuery({ page: 1, pageSize: 7 });

/** Users who have entries in the audit log (for the "User" filter). */
export const auditUsersQuery = () =>
  queryOptions({ queryKey: ['audit-users'], queryFn: () => unwrap(api.GET('/api/v1/audit/users')) });

/** The latest expenses of a vendor or a project (on their pages; accountant and administrator only). */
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
