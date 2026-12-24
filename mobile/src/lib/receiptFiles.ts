import { queryOptions } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';

import { authorizedFetch } from '@/api/client';
import { toApiError } from '@/api/errors';
import type { ReceiptDto } from '@/api/types';

// Documents that were opened stay in the private folder of the app, so the next time they open at once, also without internet.

const folder = () => new Directory(Paths.cache, 'documents');

export const isPicture = (receipt: ReceiptDto) => receipt.contentType.startsWith('image/');

async function download(receipt: ReceiptDto): Promise<string> {
  const file = new File(folder(), `${receipt.id}${isPicture(receipt) ? '.jpg' : '.pdf'}`);
  if (file.exists) return file.uri;
  // Through our own request, not <Image source={{ headers }}>: only here an old token is renewed and the request repeated
  const response = await authorizedFetch(`/api/v1/receipts/${receipt.id}/file`, {});
  if (!response.ok) throw toApiError(response, undefined);
  folder().create({ intermediates: true, idempotent: true });
  await file.write(await response.arrayBuffer());
  return file.uri;
}

/** The place of the document on the phone. */
export const receiptFileQuery = (receipt: ReceiptDto) => queryOptions({ queryKey: ['receipt-file', receipt.id], queryFn: () => download(receipt), staleTime: Infinity });

/** After signing out nobody's documents stay on the phone. */
export function forgetReceiptFiles(): void {
  try {
    if (folder().exists) folder().delete();
  } catch {
    // Android clears this folder itself when there is little room
  }
}
