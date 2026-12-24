import { t, type TextKey } from '../../i18n/index.ts';

// The same names as on the server (AuditActions.cs), which writes them to the log in English
export const auditActions = [
  'Expense created',
  'Expense changed',
  'Expense deleted',
  'Expense approved',
  'Expense rejected',
  'Expense sent back',
  'Question asked',
  'Question answered',
  'Expense paid',
  'Document added',
  'Document removed',
  'IBAN changed',
  'Roles changed',
  'Account linked to an employee',
  'Company account connected',
  'Password changed',
  'Password reset started',
  'Vendor added by VAT number',
  'Company data changed',
  'System set up',
  'People added from a list',
  'Person invited',
] as const satisfies readonly TextKey[];

/** Entries written before version 3.0 are in Lithuanian and are shown as they are. */
export function auditActionLabel(action: string): string {
  const known = auditActions.find((a) => a === action);
  return known ? t(known) : action;
}

const entityTypes: Record<string, TextKey> = { Expense: 'Expense', Receipt: 'Document', Employee: 'Employee', User: 'Account', Vendor: 'Vendor', Company: 'Company' };

/** An unknown type is shown as it is. */
export function entityTypeLabel(type: string): string {
  const known = entityTypes[type];
  return known ? t(known) : type;
}
