import { describe, expect, it } from 'vitest';
import { readListFile } from './readList.ts';

const file = (...bytes: number[]) => new Blob([new Uint8Array(bytes)]);

describe('a list saved from Excel', () => {
  it('in UTF-8', async () => {
    expect(await readListFile(new Blob(['Pavardė;Žukauskas']))).toEqual({ kind: 'text', text: 'Pavardė;Žukauskas' });
  });

  it('in the code page of an older Windows', async () => {
    // "Žąsė"
    expect(await readListFile(file(0xde, 0xe0, 0x73, 0xeb))).toEqual({ kind: 'text', text: 'Žąsė' });
  });

  it('a workbook is recognised and not shown as rubbish', async () => {
    expect(await readListFile(file(0x50, 0x4b, 0x03, 0x04))).toEqual({ kind: 'workbook' });
  });
});
