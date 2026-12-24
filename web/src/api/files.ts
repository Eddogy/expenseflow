import { apiUrl, requestHeaders } from './client.ts';
import { saveBlob } from '../lib/files.ts';
import { toApiError } from './errors.ts';

// Uploading and downloading files with a plain fetch.

/**
 * Uploads a document to an expense; throws ApiError on failure.
 * Content-Type is not set: the browser adds the multipart boundary itself.
 */
export async function uploadReceipt(expenseId: number, file: File): Promise<void> {
  const body = new FormData();
  body.append('File', file); // must match ReceiptUploadForm.File on the server
  const response = await fetch(apiUrl(`/api/v1/expenses/${expenseId}/receipts`), {
    method: 'POST',
    body,
    credentials: 'same-origin',
    headers: requestHeaders('POST'),
  });
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => undefined);
    throw toApiError(response, problem);
  }
}

/** The address where the browser opens a document (the server checks the right to see it). */
export const receiptFileUrl = (receiptId: number) => apiUrl(`/api/v1/receipts/${receiptId}/file`);

/** Downloads a file with fetch and not a link, so that an error can be shown; the name comes from Content-Disposition. */
export async function downloadFile(url: string): Promise<void> {
  const response = await fetch(apiUrl(url), { credentials: 'same-origin', headers: requestHeaders('GET') });
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => undefined);
    throw toApiError(response, problem);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') ?? '';
  // filename*=UTF-8''name or filename="name"
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition);
  let name = match?.[1] ?? match?.[2] ?? 'report';
  try {
    name = decodeURIComponent(name);
  } catch {
    // wrong percent encoding: the name stays as it is
  }

  await saveBlob(blob, name);
}
