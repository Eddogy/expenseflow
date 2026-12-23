// Routes: which address shows which page.
import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Guard } from './auth/Guard.tsx';
import { AuthLayout } from './components/AuthLayout.tsx';
import { PublicLayout } from './components/PublicLayout.tsx';
import { Layout } from './components/Layout.tsx';
import { ErrorPage } from './pages/ErrorPage.tsx';
import { PendingPage } from './pages/PendingPage.tsx';
import { ApprovalQueuePage } from './pages/approvals/ApprovalQueuePage.tsx';
import { ExpenseDetailsPage } from './pages/expenses/ExpenseDetailsPage.tsx';
import { MyExpensesPage } from './pages/expenses/MyExpensesPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { LoginPage } from './pages/auth/LoginPage.tsx';
import { RegisterPage } from './pages/auth/RegisterPage.tsx';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage.tsx';
import { RequireRole } from './components/RequireRole.tsx';
import type { Role } from './api/types.ts';

// Pages that are opened rarely are loaded only when needed, so that the first file is smaller.
const NewExpensePage = lazy(() => import('./pages/expenses/NewExpensePage.tsx').then((m) => ({ default: m.NewExpensePage })));
const EditExpensePage = lazy(() => import('./pages/expenses/EditExpensePage.tsx').then((m) => ({ default: m.EditExpensePage })));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage.tsx').then((m) => ({ default: m.AdminUsersPage })));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage.tsx').then((m) => ({ default: m.AuditLogPage })));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage.tsx').then((m) => ({ default: m.ChangePasswordPage })));
const MyDataPage = lazy(() => import('./pages/MyDataPage.tsx').then((m) => ({ default: m.MyDataPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage.tsx').then((m) => ({ default: m.PrivacyPage })));
const ApprovalDecisionPage = lazy(() => import('./pages/approvals/ApprovalDecisionPage.tsx').then((m) => ({ default: m.ApprovalDecisionPage })));
const PaymentsPage = lazy(() => import('./pages/payments/PaymentsPage.tsx').then((m) => ({ default: m.PaymentsPage })));
const DepartmentReportPage = lazy(() => import('./pages/reports/DepartmentReportPage.tsx').then((m) => ({ default: m.DepartmentReportPage })));
const MonthlyReportPage = lazy(() => import('./pages/reports/MonthlyReportPage.tsx').then((m) => ({ default: m.MonthlyReportPage })));
const ProjectDetailsPage = lazy(() => import('./pages/projects/ProjectDetailsPage.tsx').then((m) => ({ default: m.ProjectDetailsPage })));
const ProjectListPage = lazy(() => import('./pages/projects/ProjectListPage.tsx').then((m) => ({ default: m.ProjectListPage })));
const VendorDetailsPage = lazy(() => import('./pages/vendors/VendorDetailsPage.tsx').then((m) => ({ default: m.VendorDetailsPage })));
const VendorListPage = lazy(() => import('./pages/vendors/VendorListPage.tsx').then((m) => ({ default: m.VendorListPage })));
const VendorFormPage = lazy(() => import('./pages/vendors/VendorFormPage.tsx').then((m) => ({ default: m.VendorFormPage })));
const ProjectFormPage = lazy(() => import('./pages/projects/ProjectFormPage.tsx').then((m) => ({ default: m.ProjectFormPage })));
const EmployeeFormPage = lazy(() => import('./pages/employees/EmployeeFormPage.tsx').then((m) => ({ default: m.EmployeeFormPage })));
const EmployeeDetailsPage = lazy(() => import('./pages/employees/EmployeeDetailsPage.tsx').then((m) => ({ default: m.EmployeeDetailsPage })));
const EmployeeListPage = lazy(() => import('./pages/employees/EmployeeListPage.tsx').then((m) => ({ default: m.EmployeeListPage })));
const AllExpensesPage = lazy(() => import('./pages/expenses/AllExpensesPage.tsx').then((m) => ({ default: m.AllExpensesPage })));

// Who may open which page: the same roles as in the menu (Layout.tsx). The real check is on the server.
const SUBMITTERS: readonly Role[] = ['Employee', 'Manager', 'Accountant', 'Administrator']; // everyone submits their own expenses
const MANAGER: readonly Role[] = ['Manager']; // P8, P9, P10
const ACCOUNTANT: readonly Role[] = ['Accountant']; // the monthly report and the forms of vendors and projects
const PAYERS: readonly Role[] = ['Accountant', 'Manager']; // the accountant pays, and the director pays the accountant's own expense; the server refuses an ordinary manager (403)
const FINANCE_VIEW: readonly Role[] = ['Accountant', 'Administrator']; // the administrator can only look, the accountant can change
const AUDIT: readonly Role[] = ['Accountant', 'Administrator']; // both are responsible for looking after the system
const ADMIN: readonly Role[] = ['Administrator']; // P16, P17

const router = createBrowserRouter([
  // Sign-in and registration have no menu, because the user is not signed in yet.
  {
    element: <AuthLayout />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> }, // one-time link from an administrator
      // the account has no role yet, so there is no menu
      { path: '/pending', element: <PendingPage /> },
    ],
  },

  // The privacy notice is public: people must be able to read it before signing in, so there is no Guard.
  {
    element: <PublicLayout />,
    errorElement: <ErrorPage />,
    children: [{ path: '/privacy', element: <PrivacyPage /> }],
  },

  {
    // All other pages have the menu; Guard sends a visitor who is not signed in to /login.
    element: <Guard><Layout /></Guard>,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> }, // Home (summary)

      // Employee
      { path: 'expenses', element: <RequireRole roles={SUBMITTERS}><MyExpensesPage /></RequireRole> }, // My expenses
      { path: 'expenses/new', element: <RequireRole roles={SUBMITTERS}><NewExpensePage /></RequireRole> },
      { path: 'expenses/:id', element: <ExpenseDetailsPage /> }, // details of one expense
      { path: 'expenses/:id/edit', element: <RequireRole roles={SUBMITTERS}><EditExpensePage /></RequireRole> },

      // Manager
      { path: 'approvals', element: <RequireRole roles={MANAGER}><ApprovalQueuePage /></RequireRole> }, // the manager's approval queue
      { path: 'approvals/:id', element: <RequireRole roles={MANAGER}><ApprovalDecisionPage /></RequireRole> }, // the decision on one expense
      { path: 'reports/department', element: <RequireRole roles={MANAGER}><DepartmentReportPage /></RequireRole> }, // expenses of the manager's team by status and month

      // Accountant
      { path: 'all-expenses', element: <RequireRole roles={FINANCE_VIEW}><AllExpensesPage /></RequireRole> }, // all expenses (four tables together)
      { path: 'payments', element: <RequireRole roles={PAYERS}><PaymentsPage /></RequireRole> }, // approved expenses → payment
      { path: 'reports/monthly', element: <RequireRole roles={ACCOUNTANT}><MonthlyReportPage /></RequireRole> }, // monthly report
      { path: 'vendors', element: <RequireRole roles={FINANCE_VIEW}><VendorListPage /></RequireRole> }, // vendors
      { path: 'vendors/new', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'vendors/:id', element: <RequireRole roles={FINANCE_VIEW}><VendorDetailsPage /></RequireRole> },
      { path: 'vendors/:id/edit', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'projects', element: <RequireRole roles={FINANCE_VIEW}><ProjectListPage /></RequireRole> }, // projects with a budget bar
      { path: 'projects/new', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },
      { path: 'projects/:id', element: <RequireRole roles={FINANCE_VIEW}><ProjectDetailsPage /></RequireRole> },
      { path: 'projects/:id/edit', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },

      // Administrator
      { path: 'employees', element: <RequireRole roles={ADMIN}><EmployeeListPage /></RequireRole> }, // employees
      { path: 'employees/new', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'employees/:id', element: <RequireRole roles={ADMIN}><EmployeeDetailsPage /></RequireRole> },
      { path: 'employees/:id/edit', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'admin/users', element: <RequireRole roles={ADMIN}><AdminUsersPage /></RequireRole> }, // accounts and roles
      { path: 'admin/audit', element: <RequireRole roles={AUDIT}><AuditLogPage /></RequireRole> }, // audit log (administrator and accountant)

      // Everyone
      { path: 'password', element: <ChangePasswordPage /> },
      { path: 'my-data', element: <MyDataPage /> }, // my data and its download as JSON (GDPR)

      // Any unknown address
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
