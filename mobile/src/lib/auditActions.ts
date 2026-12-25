import { t, type TextKey } from '@/i18n';

// The names the server writes to the log (AuditActions.cs)
const actions = [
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

/** A name we do not know (an old entry) is shown as it is. */
export function auditActionLabel(action: string): string {
  const known = actions.find((a) => a === action);
  return known ? t(known) : action;
}
