/** Excel saves two kinds of files; the text one is what we need. */
export type ListFile = { kind: 'text'; text: string } | { kind: 'workbook' };

/** A list saved from Excel. Older versions write Lithuanian letters in the Windows code page and not in UTF-8. */
export async function readListFile(file: Blob): Promise<ListFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { kind: 'workbook' }; // "PK": .xlsx is a packed file
  try {
    return { kind: 'text', text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { kind: 'text', text: new TextDecoder('windows-1257').decode(bytes) };
  }
}
