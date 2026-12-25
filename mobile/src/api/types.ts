import type { components } from './schema';

// Types from the generated OpenAPI description (schema.d.ts).
type Schemas = components['schemas'];

export type ExpenseStatus = Schemas['ExpenseStatus'];
export type ExpenseListItem = Schemas['ExpenseListItem'];
export type ExpenseCategory = Schemas['ExpenseCategory'];
export type DocumentType = Schemas['DocumentType'];
export type ExpenseFormLookups = Schemas['ExpenseFormLookups'];
export type ExpenseDetails = Schemas['ExpenseDetailsDto'];
export type ExpenseRequest = Schemas['ExpenseRequest'];
export type VendorOption = Schemas['VendorOption'];
export type ReceiptDto = Schemas['ReceiptDto'];
export type CompanyCard = Schemas['CompanyCard'];
export type PerDiem = Schemas['PerDiemDto'];
export type TripFormLookups = Schemas['TripFormLookups'];
export type TripDates = Schemas['TripDates'];
export type TripRequest = Schemas['TripRequest'];
export type VatLoss = Schemas['VatLoss'];
export type Dashboard = Schemas['DashboardDto'];
export type ApprovalQueueItem = Schemas['ApprovalQueueItem'];
export type PaymentItem = Schemas['PaymentItem'];
export type PaymentDesk = Schemas['PaymentDesk'];
export type PaymentOrder = Schemas['PaymentOrderDto'];
export type TeamSummary = Schemas['DepartmentSummaryDto'];
export type MonthlyReport = Schemas['MonthlyReportDto'];
export type Person = Schemas['EmployeeDto'];
export type PersonRequest = Schemas['EmployeeRequest'];
export type Account = Schemas['AdminUserDto'];
export type AuditEntry = Schemas['AuditLogDto'];
export type TokenResponse = Schemas['TokenResponse'];
