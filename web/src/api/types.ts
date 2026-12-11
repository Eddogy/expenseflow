import type { components } from './schema';

// Trumpesni vardai tipams, sugeneruotiems iš OpenAPI (npm run api:types).
type Schemas = components['schemas'];

export type ExpenseCategory = Schemas['ExpenseCategory'];
export type Vendor = Schemas['VendorDto'];
export type VendorRequest = Schemas['VendorRequest'];
export type Project = Schemas['ProjectDto'];
export type ProjectRequest = Schemas['ProjectRequest'];
export type Employee = Schemas['EmployeeDto'];
export type EmployeeRequest = Schemas['EmployeeRequest'];
export type AdminUser = Schemas['AdminUserDto'];
export type ManagerOption = Schemas['ManagerOptionDto'];

// Išlaidos
export type ExpenseStatus = Schemas['ExpenseStatus'];
export type DocumentType = Schemas['DocumentType'];
export type ExpenseListRow = Schemas['ExpenseListItem'];
export type ExpenseDetailsDto = Schemas['ExpenseDetailsDto'];
export type ExpenseFormLookups = Schemas['ExpenseFormLookups'];
export type VendorOption = Schemas['VendorOption'];
export type ProjectOption = Schemas['ProjectOption'];
export type ApprovalQueueItem = Schemas['ApprovalQueueItem'];
export type PaymentItem = Schemas['PaymentItem'];
export type BatchPaymentResult = Schemas['BatchPaymentResult'];

// Ataskaitos
export type DepartmentSummary = Schemas['DepartmentSummaryDto'];
export type DepartmentSummaryRow = Schemas['DepartmentSummaryRow'];
export type MonthlyReport = Schemas['MonthlyReportDto'];
export type MonthlyReportRow = Schemas['MonthlyReportRow'];

// Pradžia, „Mano duomenys“, auditas
export type Dashboard = Schemas['DashboardDto'];
export type AttentionItem = Schemas['AttentionItemDto'];
export type MenuCounts = Schemas['MenuCounts'];
export type MonthTotal = Schemas['MonthTotalDto'];
export type MyData = Schemas['MyDataDto'];
export type AuditEntry = Schemas['AuditLogDto'];

// Bendri tipai
export type Role = 'Darbuotojas' | 'Vadovas' | 'Buhalteris' | 'Administratorius';
export type ApprovalDecision = Schemas['ApprovalDecision'];
export type RecognitionStatus = Schemas['RecognitionStatus'];
export type AllExpenseRow = Schemas['AllExpenseRow'];
