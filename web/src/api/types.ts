import type { components } from './schema';

// Shorter names for the types generated from OpenAPI (npm run api:types).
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
export type Company = Schemas['CompanyDto'];
export type CompanyRequest = Schemas['CompanyRequest'];
export type PerDiemBasis = Schemas['PerDiemBasis'];
export type PeopleImport = Schemas['PeopleImportResult'];
export type Invitation = Schemas['InvitationDto'];
export type SetupSteps = Schemas['SetupSteps'];

// Expenses
export type ExpenseStatus = Schemas['ExpenseStatus'];
export type DocumentType = Schemas['DocumentType'];
export type ExpenseListRow = Schemas['ExpenseListItem'];
export type ExpenseDetailsDto = Schemas['ExpenseDetailsDto'];
export type ExpenseFormLookups = Schemas['ExpenseFormLookups'];
export type VendorOption = Schemas['VendorOption'];
export type PerDiem = Schemas['PerDiemDto'];
export type TripFormLookups = Schemas['TripFormLookups'];
export type TripDates = Schemas['TripDates'];
export type TripRequest = Schemas['TripRequest'];
export type CompanyCard = Schemas['CompanyCard'];
export type VatLoss = Schemas['VatLoss'];
export type ProjectOption = Schemas['ProjectOption'];
export type ApprovalQueueItem = Schemas['ApprovalQueueItem'];
export type PaymentItem = Schemas['PaymentItem'];
export type PaymentChannel = Schemas['PaymentChannel'];
export type PaymentDesk = Schemas['PaymentDesk'];
export type PaymentOrder = Schemas['PaymentOrderDto'];

// Reports
export type DepartmentSummary = Schemas['DepartmentSummaryDto'];
export type DepartmentSummaryRow = Schemas['DepartmentSummaryRow'];
export type MonthlyReport = Schemas['MonthlyReportDto'];
export type MonthlyReportRow = Schemas['MonthlyReportRow'];

// Home, "My data", audit
export type Dashboard = Schemas['DashboardDto'];
export type AttentionItem = Schemas['AttentionItemDto'];
export type MenuCounts = Schemas['MenuCounts'];
export type MonthTotal = Schemas['MonthTotalDto'];
export type MyData = Schemas['MyDataDto'];
export type AuditEntry = Schemas['AuditLogDto'];

// Shared types
export type Role = 'Employee' | 'Manager' | 'Accountant' | 'Administrator';
export type ApprovalDecision = Schemas['ApprovalDecision'];
export type RecognitionStatus = Schemas['RecognitionStatus'];
export type AllExpenseRow = Schemas['AllExpenseRow'];
