import { xsrfHeaders } from './client.ts';
import { saveBlob } from '../lib/files.ts';
import { toApiError } from './errors.ts';

// Failų įkėlimas ir atsisiuntimas paprastu fetch.

/**
 * Įkelia dokumentą prie išlaidos; nepavykus meta ApiError.
 * Content-Type nerašomas: naršyklė pati prideda multipart ribą (boundary).
 */
export async function uploadReceipt(expenseId: number, file: File): Promise<void> {
  const body = new FormData();
  body.append('File', file); // turi sutapti su serverio ReceiptUploadForm.File
  const response = await fetch(`/api/v1/expenses/${expenseId}/receipts`, {
    method: 'POST',
    body,
    credentials: 'same-origin',
    headers: xsrfHeaders('POST'),
  });
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => undefined);
    throw toApiError(response, problem);
  }
}

/** Adresas, kuriuo naršyklė atidaro dokumentą (serveris patikrina teisę, R10). */
export const receiptFileUrl = (receiptId: number) => `/api/v1/receipts/${receiptId}/file`;

/** Atsisiunčia failą per fetch, ne nuoroda, kad klaidą būtų galima parodyti; vardas – iš Content-Disposition. */
export async function downloadFile(url: string): Promise<void> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    const problem: unknown = await response.json().catch(() => undefined);
    throw toApiError(response, problem);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') ?? '';
  // filename*=UTF-8''vardas arba filename="vardas"
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition);
  let name = match?.[1] ?? match?.[2] ?? 'ataskaita';
  try {
    name = decodeURIComponent(name);
  } catch {
    // neteisingas procentinis kodavimas – vardas paliekamas kaip yra
  }

  await saveBlob(blob, name);
}
