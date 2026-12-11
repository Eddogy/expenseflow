import type { components } from './schema';

// Tipai iš sugeneruoto OpenAPI aprašo (schema.d.ts).
type Schemas = components['schemas'];

export type ExpenseStatus = Schemas['ExpenseStatus'];
export type ExpenseListItem = Schemas['ExpenseListItem'];
export type ExpenseCategory = Schemas['ExpenseCategory'];
export type DocumentType = Schemas['DocumentType'];
export type ExpenseFormLookups = Schemas['ExpenseFormLookups'];
export type ExpenseDetails = Schemas['ExpenseDetailsDto'];
export type ReceiptDto = Schemas['ReceiptDto'];
export type TokenResponse = Schemas['TokenResponse'];
