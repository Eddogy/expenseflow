import type { ExpenseCategory } from '../api/types.ts';

/** Is a document still missing? A per diem has none: its proof is the calculation. */
export const lacksDocument = (e: { receiptCount: number; category: ExpenseCategory }) => e.receiptCount === 0 && e.category !== 'PerDiem';
