import { formatMoney } from '../../lib/format.ts';

const NEARLY_USED = 0.8;

/** What is left of the budget. The amount turns amber once 80% is used; over the budget it is red and has a minus. */
export function BudgetLeft({ used, limit }: { used: number; limit: number }) {
  if (limit <= 0) return <>–</>; // no budget, so there is nothing to count from
  const className = used > limit ? 'text-danger' : used >= limit * NEARLY_USED ? 'text-warning' : undefined;
  return <span className={className}>{formatMoney(limit - used)}</span>;
}
