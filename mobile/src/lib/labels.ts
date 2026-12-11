// API reikšmės ateina be lietuviškų raidžių („Iranga“), o naudotojui rodome taisyklingai.
import type { DocumentType, ExpenseCategory } from '@/api/types';

export const categoryLabels: Record<ExpenseCategory, string> = {
  Degalai: 'Degalai',
  Maitinimas: 'Maitinimas',
  Transportas: 'Transportas',
  Apgyvendinimas: 'Apgyvendinimas',
  Iranga: 'Įranga ir biuro prekės',
  Kita: 'Kita',
  Reprezentacija: 'Reprezentacija',
  Rysiai: 'Ryšiai',
};

export const documentLabels: Record<DocumentType, string> = {
  KasosKvitas: 'Kasos kvitas',
  PvmSaskaitaFaktura: 'PVM sąskaita faktūra',
  SaskaitaFaktura: 'Sąskaita faktūra',
  Kitas: 'Kitas dokumentas',
};

const months = [
  'sausis', 'vasaris', 'kovas', 'balandis', 'gegužė', 'birželis',
  'liepa', 'rugpjūtis', 'rugsėjis', 'spalis', 'lapkritis', 'gruodis',
];

/** „2026-11-23“ → „2026 m. lapkritis“ (sąrašo skyrių antraštės). Mėnesių pavadinimai rašomi patys, kad nepriklausytume nuo telefono kalbos. */
export function monthTitle(isoDate: string): string {
  const month = Number(isoDate.slice(5, 7));
  return `${isoDate.slice(0, 4)} m. ${months[month - 1] ?? ''}`;
}
