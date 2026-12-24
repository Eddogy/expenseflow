import { formatMoney } from '../../lib/format.ts';

/** What is left of the budget; when more is spent than planned, the amount is red and has a minus. */
export function BudgetLeft({ used, limit }: { used: number; limit: number }) {
  if (limit <= 0) return <>–</>; // no budget, so there is nothing to count from
  return <span className={used > limit ? 'text-danger' : undefined}>{formatMoney(limit - used)}</span>;
}
