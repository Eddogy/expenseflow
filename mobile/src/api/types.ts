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
export type TokenResponse = Schemas['TokenResponse'];
