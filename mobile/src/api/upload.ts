import { File } from 'expo-file-system';

import { addDemoReceipt } from '@/demo/demoServer';
import { demoRole } from '@/demo/demoMode';

import { authorizedFetch } from './client';
import { toApiError } from './errors';
import type { components } from './schema';
import type { ReceiptDto } from './types';

/** Ką telefonas atpažino čekyje (FR-14); serveris tai saugo, kad būtų matyti, ką žmogus pakeitė. */
export interface ReceiptRecognition {
  amount: number | null;
  date: string | null;
  vendor: string | null;
  status: components['schemas']['RecognitionStatus'];
}

/** Nuotrauka su atpažinimo rezultatu (jei buvo). */
export interface ReceiptPhoto {
  uri: string;
  recognition: ReceiptRecognition | null;
}

/** Čekio nuotraukos įkėlimas (multipart/form-data) prie jau sukurtos išlaidos. */
export async function uploadReceipt(expenseId: number, photo: ReceiptPhoto): Promise<ReceiptDto> {
  // Demo režime failas niekur nesiunčiamas – telefone įsimename tik įrašą apie čekį.
  if (demoRole()) return addDemoReceipt(expenseId, photo);
  const form = new FormData();
  // Expo `fetch` failą priima kaip `File` iš expo-file-system: jis pats perskaito nuotrauką iš telefono atminties.
  // Senasis React Native būdas { uri, name, type } čia meta klaidą.
  form.append('file', new File(photo.uri));
  const r = photo.recognition;
  if (r) {
    // Laukų vardai – kaip serverio ReceiptUploadForm. Suma – su tašku: serveris formos laukus skaito be lietuviško kablelio.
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
