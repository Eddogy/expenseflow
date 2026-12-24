// Routes: which address shows which page.
import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Guard } from './auth/Guard.tsx';
import { AuthLayout } from './components/AuthLayout.tsx';
import { PublicLayout } from './components/PublicLayout.tsx';
import { Layout } from './components/Layout.tsx';
import { ErrorPage } from './pages/ErrorPage.tsx';
import { PendingPage } from './pages/PendingPage.tsx';
import { ApprovalsPage } from './pages/approvals/ApprovalsPage.tsx';
import { ExpenseDetailsPage } from './pages/expenses/ExpenseDetailsPage.tsx';
import { MyExpensesPage } from './pages/expenses/MyExpensesPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { LoginPage } from './pages/auth/LoginPage.tsx';
import { RegisterPage } from './pages/auth/RegisterPage.tsx';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage.tsx';
import { WelcomePage } from './pages/auth/WelcomePage.tsx';
import { RequireRole } from './components/RequireRole.tsx';
import { ChoosePerson } from './demo/index.ts';
import type { Role } from './api/types.ts';

// Pages that are opened rarely are loaded only when needed, so that the first file is smaller.
const NewExpensePage = lazy(() => import('./pages/expenses/NewExpensePage.tsx').then((m) => ({ default: m.NewExpensePage })));
const NewTripPage = lazy(() => import('./pages/expenses/NewTripPage.tsx').then((m) => ({ default: m.NewTripPage })));
const EditExpensePage = lazy(() => import('./pages/expenses/EditExpensePage.tsx').then((m) => ({ default: m.EditExpensePage })));
const SetupPage = lazy(() => import('./pages/auth/SetupPage.tsx').then((m) => ({ default: m.SetupPage })));
const CompanyPage = lazy(() => import('./pages/admin/CompanyPage.tsx').then((m) => ({ default: m.CompanyPage })));
const ImportPeoplePage = lazy(() => import('./pages/employees/ImportPeoplePage.tsx').then((m) => ({ default: m.ImportPeoplePage })));
const InvitationsPage = lazy(() => import('./pages/employees/InvitationsPage.tsx').then((m) => ({ default: m.InvitationsPage })));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage.tsx').then((m) => ({ default: m.AuditLogPage })));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage.tsx').then((m) => ({ default: m.ChangePasswordPage })));
const MyDataPage = lazy(() => import('./pages/MyDataPage.tsx').then((m) => ({ default: m.MyDataPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage.tsx').then((m) => ({ default: m.PrivacyPage })));
const PaymentOrderPage = lazy(() => import('./pages/payments/PaymentOrderPage.tsx').then((m) => ({ default: m.PaymentOrderPage })));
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
const MANAGER: readonly Role[] = ['Manager']; // approvals and the team report
const ACCOUNTANT: readonly Role[] = ['Accountant']; // all expenses, the monthly report, vendors and projects
const PAYERS: readonly Role[] = ['Accountant', 'Manager']; // the accountant pays, and the director pays the accountant's own expense; the server refuses an ordinary manager (403)
const ADMIN: readonly Role[] = ['Administrator']; // people, their rights and the audit log

const router = createBrowserRouter([
  // Sign-in and registration have no menu, because the user is not signed in yet.
  {
    element: <AuthLayout />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/login', element: ChoosePerson ? <Suspense><ChoosePerson /></Suspense> : <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> }, // one-time link from an administrator
      { path: '/welcome', element: <WelcomePage /> }, // an invitation: the first password
      { path: '/setup', element: <SetupPage /> }, // the first start, only while the system is empty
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
      { path: 'expenses/new/trip', element: <RequireRole roles={SUBMITTERS}><NewTripPage /></RequireRole> }, // a per diem
      { path: 'expenses/:id', element: <ExpenseDetailsPage /> }, // details of one expense
      { path: 'expenses/:id/edit', element: <RequireRole roles={SUBMITTERS}><EditExpensePage /></RequireRole> },

      // Manager
      { path: 'approvals/:id?', element: <RequireRole roles={MANAGER}><ApprovalsPage /></RequireRole> }, // the queue and one expense next to it
      { path: 'reports/department', element: <RequireRole roles={MANAGER}><DepartmentReportPage /></RequireRole> }, // expenses of the manager's team by status and month

      // Accountant
      { path: 'all-expenses', element: <RequireRole roles={ACCOUNTANT}><AllExpensesPage /></RequireRole> }, // all expenses (four tables together)
      { path: 'payments', element: <RequireRole roles={PAYERS}><PaymentsPage /></RequireRole> }, // approved expenses → payment
      { path: 'payments/orders/:id', element: <RequireRole roles={PAYERS}><PaymentOrderPage /></RequireRole> }, // one payment order: the bank sends people back here
      { path: 'reports/monthly', element: <RequireRole roles={ACCOUNTANT}><MonthlyReportPage /></RequireRole> }, // monthly report
      { path: 'vendors', element: <RequireRole roles={ACCOUNTANT}><VendorListPage /></RequireRole> }, // vendors
      { path: 'vendors/new', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'vendors/:id', element: <RequireRole roles={ACCOUNTANT}><VendorDetailsPage /></RequireRole> },
      { path: 'vendors/:id/edit', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'projects', element: <RequireRole roles={ACCOUNTANT}><ProjectListPage /></RequireRole> }, // projects with a budget bar
      { path: 'projects/new', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },
      { path: 'projects/:id', element: <RequireRole roles={ACCOUNTANT}><ProjectDetailsPage /></RequireRole> },
      { path: 'projects/:id/edit', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },

      // Administrator
      { path: 'employees', element: <RequireRole roles={ADMIN}><EmployeeListPage /></RequireRole> }, // people: their records, accounts and rights
      { path: 'employees/new', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'employees/import', element: <RequireRole roles={ADMIN}><ImportPeoplePage /></RequireRole> },
      { path: 'employees/invitations', element: <RequireRole roles={ADMIN}><InvitationsPage /></RequireRole> },
      { path: 'company', element: <RequireRole roles={ADMIN}><CompanyPage /></RequireRole> }, // our own company
      { path: 'employees/:id', element: <RequireRole roles={ADMIN}><EmployeeDetailsPage /></RequireRole> },
      { path: 'employees/:id/edit', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'admin/audit', element: <RequireRole roles={ADMIN}><AuditLogPage /></RequireRole> }, // audit log

      // Everyone
      { path: 'password', element: <ChangePasswordPage /> },
      { path: 'my-data', element: <MyDataPage /> }, // my data and its download as JSON (GDPR)

      // Any unknown address
      { path: '*', element: <NotFoundPage /> },
    ],
  },
], { basename: import.meta.env.BASE_URL });

function App() {
  return <RouterProvider router={router} />;
}

export default App;
