import type { ApprovalQueueItem } from '../../api/types.ts';
import { lacksDocument } from '../../lib/documents.ts';

/** Only expenses with a document, without warnings and without a talk can be approved together; the manager must look at the others one by one. */
export const canBulkApprove = (d: ApprovalQueueItem) => !lacksDocument(d) && d.warnings.length === 0 && !d.waitsForAnswer && d.answer === null;
