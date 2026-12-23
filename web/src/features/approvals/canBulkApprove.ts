import type { ApprovalQueueItem } from '../../api/types.ts';

/** Only expenses with a document, without warnings and without a talk can be approved together; the manager must look at the others one by one. */
export const canBulkApprove = (d: ApprovalQueueItem) => d.receiptCount > 0 && d.warnings.length === 0 && !d.waitsForAnswer && d.answer === null;
