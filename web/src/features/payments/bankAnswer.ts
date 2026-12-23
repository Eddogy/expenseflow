import { t } from '../../i18n/index.ts';
import type { BatchPaymentResult } from '../../api/types.ts';
import { formatMoney } from '../../lib/format.ts';

/** The answer of the bank in one short sentence: how many were paid (up to 3 with numbers) and which were refused and why. */
export function bankAnswer(result: BatchPaymentResult): string {
  const paid = result.lines.filter((l) => l.paid);
  const failed = result.lines.filter((l) => !l.paid);
  const parts: string[] = [];
  if (paid.length > 0) {
    const numbers = paid.length <= 3 ? ` (${paid.map((l) => `#${l.expenseId} – ${l.paymentReference ?? ''}`).join(', ')})` : '';
    parts.push(t('The bank accepted {{count}} payments, {{total}} in total{{numbers}}.', { count: result.paidCount, total: formatMoney(result.paidAmount), numbers }));
  }
  if (failed.length > 0) parts.push(t('Not paid: {{list}}', { list: failed.map((l) => `#${l.expenseId} – ${l.error ?? ''}`).join(' ') }));
  return parts.join(' ');
}
