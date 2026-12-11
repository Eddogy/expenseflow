// Lietuviški API išvardijimų (enum) pavadinimai; Record reikalauja pavadinimo kiekvienai reikšmei.
import type { Role } from '../api/types.ts';
import type { ApprovalDecision, DocumentType, ExpenseCategory, ExpenseStatus, RecognitionStatus } from '../api/types.ts';

export const statusLabels: Record<ExpenseStatus, string> = {
  Pateikta: 'Pateikta',
  Patvirtinta: 'Patvirtinta',
  Atmesta: 'Atmesta',
  Apmoketa: 'Apmokėta',
};

/** Ar tekstas yra būsena. Object.hasOwn, nes „in“ praleistų paveldėtas savybes, pvz., 'toString'. */
export function isStatus(value: string): value is ExpenseStatus {
  return Object.hasOwn(statusLabels, value);
}

export const categoryLabels: Record<ExpenseCategory, string> = {
  Degalai: 'Degalai',
  Maitinimas: 'Maitinimas',
  Transportas: 'Transportas',
  Apgyvendinimas: 'Apgyvendinimas',
  Iranga: 'Įranga ir biuro prekės',
  Kita: 'Kita',
  Reprezentacija: 'Reprezentacija',
  Rysiai: 'Ryšiai', // atskira sąnaudų eilutė, todėl ne „Kita“
};

export const documentTypeLabels: Record<DocumentType, string> = {
  KasosKvitas: 'Kasos kvitas',
  PvmSaskaitaFaktura: 'PVM sąskaita faktūra',
  SaskaitaFaktura: 'Sąskaita faktūra',
  Kitas: 'Kitas dokumentas',
};

export const decisionLabels: Record<ApprovalDecision, string> = {
  Patvirtinta: 'Patvirtinta',
  Atmesta: 'Atmesta',
};

export const recognitionLabels: Record<RecognitionStatus, string> = {
  Neapdorota: 'Neatpažinta',
  Atpazinta: 'Atpažinta telefone',
  Nepavyko: 'Atpažinti nepavyko',
};

/** Pasirinkimai sąrašui <select>: [{ value: 'Degalai', label: 'Degalai' }, …]. */
export function optionsOf<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

/** Mėnesių pavadinimai (0 – sausis); didžiąja raide, nes rodomi atskirai, ne sakinyje. */
export const monthNames = ['Sausis', 'Vasaris', 'Kovas', 'Balandis', 'Gegužė', 'Birželis', 'Liepa', 'Rugpjūtis', 'Rugsėjis', 'Spalis', 'Lapkritis', 'Gruodis'];
export const monthShort = ['Saus.', 'Vas.', 'Kov.', 'Bal.', 'Geg.', 'Birž.', 'Liep.', 'Rugpj.', 'Rugs.', 'Spal.', 'Lapkr.', 'Gruod.'];

export const roleLabels: Record<Role, string> = {
  Darbuotojas: 'Darbuotojas',
  Vadovas: 'Vadovas',
  Buhalteris: 'Buhalteris',
  Administratorius: 'Administratorius',
};

