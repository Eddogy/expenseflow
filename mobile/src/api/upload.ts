import { File } from 'expo-file-system';

import { authorizedFetch } from './client';
import { toApiError } from './errors';
import type { components } from './schema';
import type { ReceiptDto } from './types';

/** What the phone recognised on the receipt. The server keeps it, so that it is visible what the person changed. */
export interface ReceiptRecognition {
  amount: number | null;
  date: string | null;
  vendor: string | null;
  status: components['schemas']['RecognitionStatus'];
}

/** A photo with the recognition result, if there was one. */
export interface ReceiptPhoto {
  uri: string;
  recognition: ReceiptRecognition | null;
}

/** Uploads a photo of the receipt (multipart/form-data) to an expense that already exists. */
export async function uploadReceipt(expenseId: number, photo: ReceiptPhoto): Promise<ReceiptDto> {
  const form = new FormData();
  // Expo `fetch` takes the file as a `File` from expo-file-system, which reads the photo from the phone itself.
  // The old React Native way { uri, name, type } throws here.
  form.append('file', new File(photo.uri));
  const r = photo.recognition;
  if (r) {
    // Field names as in ReceiptUploadForm on the server. The amount has a point: the server reads form fields without a decimal comma.
    form.append('RecognitionStatus', r.status);
    if (r.amount !== null) form.append('RecognizedAmount', r.amount.toFixed(2));
    if (r.date) form.append('RecognizedDate', r.date);
    if (r.vendor) form.append('RecognizedVendor', r.vendor.slice(0, 100));
  }

  const response = await authorizedFetch(`/api/v1/expenses/${expenseId}/receipts`, { method: 'POST', body: form });
  const body: unknown = (response.headers.get('Content-Type') ?? '').includes('json') ? await response.json() : undefined;
  if (!response.ok) throw toApiError(response, body);
  return body as ReceiptDto;
}
