// The requests of the app in one place: the same key means the same data, so a screen opens from what is already loaded.
import { infiniteQueryOptions, keepPreviousData, queryOptions, skipToken, type QueryClient } from '@tanstack/react-query';

import { api, unwrap } from './client';
import type { ExpenseStatus, TripDates } from './types';

const PAGE_SIZE = 20;

/** My expenses, newest first; with words or a status – a search. The server searches, because the phone has only a part of the list. */
export const myExpensesQuery = (search = '', status?: ExpenseStatus) =>
  infiniteQueryOptions({
    queryKey: ['expenses', 'mine', search, status ?? 'all'],
    queryFn: ({ pageParam, signal }) =>
      unwrap(api.GET('/api/v1/expenses', { signal, params: { query: { page: pageParam, pageSize: PAGE_SIZE, ...(search && { search }), ...(status && { status }) } } })),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
    placeholderData: keepPreviousData, // while the next letter is searched for, the found ones stay
  });

export const dashboardQuery = () => queryOptions({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });

export const expenseQuery = (id: number) =>
  queryOptions({
    queryKey: ['expenses', 'details', id],
    queryFn: () => unwrap(api.GET('/api/v1/expenses/{id}', { params: { path: { id } } })),
    enabled: Number.isInteger(id),
  });

export const expenseFormQuery = () => queryOptions({ queryKey: ['lookups', 'expense-form'], queryFn: () => unwrap(api.GET('/api/v1/lookups/expense-form')) });

export const tripFormQuery = () => queryOptions({ queryKey: ['lookups', 'trip-form'], queryFn: () => unwrap(api.GET('/api/v1/trips/form')) });

/** The amount for the trip, worked out by the server while the form is being filled in. */
export const perDiemQuery = (dates: TripDates | null) =>
  queryOptions({
    queryKey: ['per-diem', dates],
    queryFn:
      dates === null
        ? skipToken
        : ({ signal }) =>
            unwrap(api.GET('/api/v1/trips/per-diem', { signal, params: { query: { CountryCode: dates.countryCode, From: dates.from, LeftAt: dates.leftAt, To: dates.to, BackAt: dates.backAt } } })),
    retry: false, // a wrong date does not become right
  });

/** The team's expenses that wait for this manager, with the warnings the server has worked out. */
export const approvalsQuery = () => queryOptions({ queryKey: ['approvals'], queryFn: () => unwrap(api.GET('/api/v1/approvals')) });

/** Approved expenses that wait for money. */
export const paymentsQuery = () => queryOptions({ queryKey: ['payments', 'list'], queryFn: () => unwrap(api.GET('/api/v1/payments')) });

/** The ways this person can pay, and the orders that are not finished yet. */
export const paymentDeskQuery = () => queryOptions({ queryKey: ['payments', 'desk'], queryFn: () => unwrap(api.GET('/api/v1/payments/orders')) });

/** One order. The server first asks the bank about it, so this is a POST: the answer may change the order. */
export const paymentOrderQuery = (id: number) =>
  queryOptions({
    queryKey: ['payments', 'order', id],
    queryFn: () => unwrap(api.POST('/api/v1/payments/orders/{id}/check', { params: { path: { id } } })),
    enabled: Number.isInteger(id),
  });

/** What the team spent in a year: a row for each person and month. */
export const teamReportQuery = (year: number) =>
  queryOptions({ queryKey: ['reports', 'team', year], queryFn: () => unwrap(api.GET('/api/v1/reports/department', { params: { query: { year } } })) });

export const monthReportQuery = (year: number, month: number) =>
  queryOptions({ queryKey: ['reports', 'month', year, month], queryFn: () => unwrap(api.GET('/api/v1/reports/monthly', { params: { query: { year, month } } })) });

export const peopleQuery = () => queryOptions({ queryKey: ['people'], queryFn: () => unwrap(api.GET('/api/v1/employees')) });

/** How people sign in and what they may do. */
export const accountsQuery = () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(api.GET('/api/v1/admin/users')) });

export const meQuery = () => queryOptions({ queryKey: ['me'], queryFn: () => unwrap(api.GET('/api/v1/auth/me')), staleTime: Infinity });

const AUDIT_PAGE = 30;
export const auditQuery = () =>
  infiniteQueryOptions({
    queryKey: ['audit'],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET('/api/v1/audit', { signal, params: { query: { page: pageParam, pageSize: AUDIT_PAGE } } })),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });

/**
 * After any change of an expense. The home screen is loaded again even while it is covered, so it is ready when the person
 * returns; the expenses opened before are loaded again only when they are opened.
 */
export const refreshExpenses = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: ['expenses'] }),
    client.invalidateQueries({ queryKey: myExpensesQuery().queryKey, refetchType: 'all' }),
    client.invalidateQueries({ queryKey: dashboardQuery().queryKey, refetchType: 'all' }),
    ...['approvals', 'payments', 'reports', 'audit'].map((key) => client.invalidateQueries({ queryKey: [key] })),
  ]);

/** After a change of a person or of their account. */
export const refreshPeople = (client: QueryClient) =>
  Promise.all(['people', 'accounts', 'dashboard', 'audit'].map((key) => client.invalidateQueries({ queryKey: [key] })));
