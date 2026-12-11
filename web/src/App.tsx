// Maršrutai: kuris adresas rodo kurį puslapį.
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
import { RequireRole } from './components/RequireRole.tsx';
import type { Role } from './api/types.ts';

// Retai atidaromi puslapiai kraunami tik prireikus, kad pradinis failas būtų mažesnis.
const FormDemoPage = lazy(() => import('./pages/dev/FormDemoPage.tsx').then((m) => ({ default: m.FormDemoPage })));
const NewExpensePage = lazy(() => import('./pages/expenses/NewExpensePage.tsx').then((m) => ({ default: m.NewExpensePage })));
const EditExpensePage = lazy(() => import('./pages/expenses/EditExpensePage.tsx').then((m) => ({ default: m.EditExpensePage })));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage.tsx').then((m) => ({ default: m.AdminUsersPage })));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLogPage.tsx').then((m) => ({ default: m.AuditLogPage })));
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

// Kas kurį puslapį gali atidaryti – tie patys vaidmenys kaip meniu (Layout.tsx). Tikrąją patikrą daro serveris.
const SUBMITTERS: readonly Role[] = ['Darbuotojas', 'Vadovas', 'Buhalteris', 'Administratorius']; // P4, P5, P7 – savo išlaidas teikia visi (administratorius irgi darbuotojas)
const MANAGER: readonly Role[] = ['Vadovas']; // P8, P9, P10
const ACCOUNTANT: readonly Role[] = ['Buhalteris']; // P15 ir katalogų formos
const PAYERS: readonly Role[] = ['Buhalteris', 'Vadovas']; // P12 – apmoka buhalteris, o buhalterio išlaidą – direktorius (R11); paprastą vadovą serveris atmeta (403)
const FINANCE_VIEW: readonly Role[] = ['Buhalteris', 'Administratorius']; // P11, P13, P14 – administratorius tik peržiūri, keičia buhalteris
const AUDIT: readonly Role[] = ['Buhalteris', 'Administratorius']; // P21 – abu atsakingi už sistemos priežiūrą
const ADMIN: readonly Role[] = ['Administratorius']; // P16, P17

// Sąmoningai lūžtantis komponentas klaidų puslapiui patikrinti (/dev/klaida).
function DevErrorTrigger(): never {
  throw new Error('Bandomoji klaida (tik kūrimo režimas)');
}

const router = createBrowserRouter([
  // Prisijungimas ir registracija – be meniu, nes naudotojas dar neprisijungęs.
  {
    element: <AuthLayout />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      // P20 – paskyra dar be vaidmens, todėl be meniu (R20)
      { path: '/pending', element: <PendingPage /> },
    ],
  },

  // P19 – privatumo pranešimas viešas: jį turi matyti ir neprisijungęs, todėl be Guard.
  {
    element: <PublicLayout />,
    errorElement: <ErrorPage />,
    children: [{ path: '/privacy', element: <PrivacyPage /> }],
  },

  {
    // Kiti puslapiai – su meniu; neprisijungusį Guard nukreipia į /login.
    element: <Guard><Layout /></Guard>,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> }, // P3 – Pradžia (suvestinė)

      // Darbuotojas
      { path: 'expenses', element: <RequireRole roles={SUBMITTERS}><MyExpensesPage /></RequireRole> }, // P4 – Mano išlaidos
      { path: 'expenses/new', element: <RequireRole roles={SUBMITTERS}><NewExpensePage /></RequireRole> },
      { path: 'expenses/:id', element: <ExpenseDetailsPage /> }, // P6 – išlaidos peržiūra
      { path: 'expenses/:id/edit', element: <RequireRole roles={SUBMITTERS}><EditExpensePage /></RequireRole> },

      // Vadovas
      { path: 'approvals', element: <RequireRole roles={MANAGER}><ApprovalQueuePage /></RequireRole> }, // P8 – vadovo tvirtinimo eilė
      { path: 'approvals/:id', element: <RequireRole roles={MANAGER}><ApprovalDecisionPage /></RequireRole> }, // P9 – sprendimas dėl vienos išlaidos
      { path: 'reports/department', element: <RequireRole roles={MANAGER}><DepartmentReportPage /></RequireRole> }, // P10 – pavaldinių išlaidos pagal būsenas ir mėnesius

      // Buhalteris
      { path: 'all-expenses', element: <RequireRole roles={FINANCE_VIEW}><AllExpensesPage /></RequireRole> }, // P11 – visos išlaidos (JOIN per 4 lenteles)
      { path: 'payments', element: <RequireRole roles={PAYERS}><PaymentsPage /></RequireRole> }, // P12 – patvirtintos išlaidos → pažymėti apmokėta
      { path: 'reports/monthly', element: <RequireRole roles={ACCOUNTANT}><MonthlyReportPage /></RequireRole> }, // P15 – mėnesio ataskaita
      { path: 'vendors', element: <RequireRole roles={FINANCE_VIEW}><VendorListPage /></RequireRole> }, // P13 – pardavėjai
      { path: 'vendors/new', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'vendors/:id', element: <RequireRole roles={FINANCE_VIEW}><VendorDetailsPage /></RequireRole> },
      { path: 'vendors/:id/edit', element: <RequireRole roles={ACCOUNTANT}><VendorFormPage /></RequireRole> },
      { path: 'projects', element: <RequireRole roles={FINANCE_VIEW}><ProjectListPage /></RequireRole> }, // P14 – projektai su biudžeto juosta
      { path: 'projects/new', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },
      { path: 'projects/:id', element: <RequireRole roles={FINANCE_VIEW}><ProjectDetailsPage /></RequireRole> },
      { path: 'projects/:id/edit', element: <RequireRole roles={ACCOUNTANT}><ProjectFormPage /></RequireRole> },

      // Administratorius
      { path: 'employees', element: <RequireRole roles={ADMIN}><EmployeeListPage /></RequireRole> }, // P16 – darbuotojai
      { path: 'employees/new', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'employees/:id', element: <RequireRole roles={ADMIN}><EmployeeDetailsPage /></RequireRole> },
      { path: 'employees/:id/edit', element: <RequireRole roles={ADMIN}><EmployeeFormPage /></RequireRole> },
      { path: 'admin/users', element: <RequireRole roles={ADMIN}><AdminUsersPage /></RequireRole> }, // P17 – paskyros ir vaidmenys
      { path: 'admin/audit', element: <RequireRole roles={AUDIT}><AuditLogPage /></RequireRole> }, // P21 – audito žurnalas (administratorius ir buhalteris)

      // Visiems
      { path: 'my-data', element: <MyDataPage /> }, // P18 – mano duomenys ir atsisiuntimas JSON (BDAR)

      // Bandomieji maršrutai – tik kūrimo režime; produkcinėje versijoje jie išmetami.
      ...(import.meta.env.DEV
        ? [
            { path: 'dev/klaida', Component: DevErrorTrigger },
            { path: 'dev/forma', element: <FormDemoPage /> },
          ]
        : []),
      // Bet koks nežinomas adresas
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
