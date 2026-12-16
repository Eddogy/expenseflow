// Pavyzdiniai demo režimo duomenys: kelios išlaidos, pardavėjai ir projektai, kad sąrašas nebūtų tuščias.
// Datos skaičiuojamos nuo šiandienos, todėl išlaidos visada „šviežios“, kada programėlę beatidarytum.
import type { ExpenseCategory, ExpenseDetails, ExpenseFormLookups, ReceiptDto } from '@/api/types';
import { addDays } from '@/lib/format';

/** Išlaida taip, kaip ji laikoma telefone: be leidimų – juos kiekvieną kartą apskaičiuoja demo serveris pagal vaidmenį. */
export type StoredExpense = Omit<ExpenseDetails, 'permissions'>;

/** Demo žmonės: darbuotojas teikia išlaidas, vadovė jas tvirtina, buhalterė apmoka. */
export const EMPLOYEE = { id: 1, name: 'Paulius Jankauskas' };
export const MANAGER = { id: 2, name: 'Eglė Petrauskienė' };
const ACCOUNTANT = 'Gabija Žukauskienė';
const RUTA = { id: 3, name: 'Rūta Kazlauskaitė' };
const MANTAS = { id: 4, name: 'Mantas Vaitkus' };

// Tie patys pardavėjai kaip sistemos duomenyse – pavyzdiniuose čekiuose esantys pardavėjai atpažįstami automatiškai.
export const VENDORS: { id: number; name: string; vatCode: string; category: ExpenseCategory }[] = [
  { id: 1, name: 'Circle K Kaunas Savanorių', vatCode: 'LT788365506', category: 'Degalai' },
  { id: 2, name: 'Viada Jonava', vatCode: 'LT204842599', category: 'Degalai' },
  { id: 3, name: 'Neste Express Kaunas', vatCode: 'LT677500314', category: 'Degalai' },
  { id: 4, name: 'Orlen Kaunas Pramonės', vatCode: 'LT503784951', category: 'Degalai' },
  { id: 5, name: 'Maxima Akropolis', vatCode: 'LT838012537', category: 'Maitinimas' },
  { id: 6, name: 'IKI Kalniečiai', vatCode: 'LT392419689', category: 'Maitinimas' },
  { id: 7, name: 'Rimi Savanorių', vatCode: 'LT821046028', category: 'Maitinimas' },
  { id: 8, name: 'Vero Cafe Laisvės al.', vatCode: 'LT837555597', category: 'Maitinimas' },
  { id: 9, name: 'Caffeine Kaunas', vatCode: 'LT475407207', category: 'Maitinimas' },
  { id: 10, name: 'Hesburger Kaunas', vatCode: 'LT547354864', category: 'Maitinimas' },
  { id: 11, name: 'Čili pica Kaunas', vatCode: 'LT390618847', category: 'Maitinimas' },
  { id: 12, name: 'Jammi Kaunas', vatCode: 'LT918895755', category: 'Maitinimas' },
  { id: 13, name: 'Bolt Operations', vatCode: 'EE102345619', category: 'Transportas' },
  { id: 14, name: 'Kautra', vatCode: 'LT193073368', category: 'Transportas' },
  { id: 15, name: 'LTG Link', vatCode: 'LT828347285', category: 'Transportas' },
  { id: 16, name: 'Ryanair', vatCode: 'IE9876543W', category: 'Transportas' },
  { id: 17, name: 'airBaltic', vatCode: 'LV40003245999', category: 'Transportas' },
  { id: 18, name: 'CityBee', vatCode: 'LT248527220', category: 'Transportas' },
  { id: 19, name: 'Radisson Blu Kaunas', vatCode: 'LT226978043', category: 'Apgyvendinimas' },
  { id: 20, name: 'Ibis Kaunas Centre', vatCode: 'LT858176252', category: 'Apgyvendinimas' },
  { id: 21, name: 'Park Inn Vilnius', vatCode: 'LT807001594', category: 'Apgyvendinimas' },
  { id: 22, name: 'Amberton Klaipėda', vatCode: 'LT502831663', category: 'Apgyvendinimas' },
  { id: 23, name: 'Senukai Kaunas', vatCode: 'LT233735286', category: 'Iranga' },
  { id: 24, name: 'Topo centras', vatCode: 'LT675347897', category: 'Iranga' },
  { id: 25, name: 'Pigu.lt', vatCode: 'LT133115921', category: 'Iranga' },
  { id: 26, name: 'Telia Lietuva', vatCode: 'LT236360824', category: 'Rysiai' },
  { id: 27, name: 'Depo Kaunas', vatCode: 'LT456078745', category: 'Iranga' },
];

export const PROJECTS = [
  { id: 1, code: 'PRJ-2026-001', name: 'UAB „Baltijos medis“ – sandėlio apskaitos sistema', startDate: '2026-08-05', endDate: null },
  { id: 2, code: 'PRJ-2026-002', name: 'UAB „Nemuno logistika“ – klientų portalo kūrimas', startDate: '2026-04-12', endDate: null },
];

const ALL_CATEGORIES: ExpenseCategory[] = ['Degalai', 'Maitinimas', 'Transportas', 'Apgyvendinimas', 'Iranga', 'Kita', 'Reprezentacija', 'Rysiai'];

/** Formos sąrašai – tokie patys kaip serverio: PVM tarifai Lietuvoje, apgyvendinimui siūloma 12 %, kitiems 21 %. */
export const LOOKUPS: ExpenseFormLookups = {
  vendors: VENDORS,
  projects: PROJECTS,
  vatRates: [21, 12, 5, 0],
  categories: ALL_CATEGORIES.map((category) => ({ category, defaultVatRate: category === 'Apgyvendinimas' ? 12 : 21 })),
  hireDate: '2023-02-01',
};

/** PVM iš sumos su PVM, apvalinant įprastai (0,005 → 0,01), kaip serverio skaičiuoklė. */
export function vatFromGross(gross: number, rate: number): number {
  return Math.round(((gross * rate) / (100 + rate)) * 100 + Number.EPSILON) / 100;
}

/** Laikas ISO formatu (UTC) dienos viduryje – kad sąraše data nepasislinktų dėl laiko juostos. */
function at(date: string, hour: number): string {
  return `${date}T${String(hour).padStart(2, '0')}:15:00.000Z`;
}

function receipt(id: number, date: string): ReceiptDto {
  return {
    id,
    fileName: `cekis_${id}.jpg`,
    contentType: 'image/jpeg',
    fileSize: 240_000,
    uploadedAt: at(date, 9),
    recognizedAmount: null,
    recognizedDate: null,
    recognizedVendor: null,
    recognitionStatus: 'Neapdorota',
  };
}

interface SampleInput {
  id: number;
  employee: { id: number; name: string };
  vendorId: number;
  projectId: number;
  daysAgo: number;
  amount: number;
  description: string;
  receiptNumber: string;
  withReceipt: boolean;
}

/** Viena pavyzdinė išlaida „Pateikta“ būsenoje; kitos būsenos pridedamos žemiau. */
function sample(today: string, s: SampleInput): StoredExpense {
  const vendor = VENDORS.find((v) => v.id === s.vendorId);
  const project = PROJECTS.find((p) => p.id === s.projectId);
  // Pavyzdžiai rašyti ranka – neegzistuojantis numeris būtų mūsų klaida, ne naudotojo.
  if (!vendor || !project) throw new Error(`Pavyzdinėje išlaidoje #${s.id} blogas pardavėjas arba projektas.`);
  const date = addDays(today, -s.daysAgo);
  const vatRate = vendor.category === 'Apgyvendinimas' ? 12 : 21;
  return {
    id: s.id,
    employeeId: s.employee.id,
    employeeName: s.employee.name,
    vendorId: vendor.id,
    vendorName: vendor.name,
    vendorVatCode: vendor.vatCode,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    expenseDate: date,
    amount: s.amount,
    vatRate,
    vatAmount: vatFromGross(s.amount, vatRate),
    category: vendor.category,
    documentType: 'KasosKvitas',
    description: s.description,
    participants: null,
    receiptNumber: s.receiptNumber,
    status: 'Pateikta',
    createdAt: at(date, 15),
    updatedAt: null,
    paidAt: null,
    paymentReference: null,
    paidByName: null,
    receipts: s.withReceipt ? [receipt(s.id, date)] : [],
    approvals: [],
    rowVersion: 'AAAAAAAAB9E=',
  };
}

/** Pavyzdinės išlaidos: darbuotojo – visomis būsenomis, kitų darbuotojų – laukia vadovės sprendimo. */
export function createSampleExpenses(today: string): StoredExpense[] {
  const approved = (e: StoredExpense, comment: string | null): StoredExpense => ({
    ...e,
    status: 'Patvirtinta',
    approvals: [{ id: e.id * 10, approverName: MANAGER.name, decision: 'Patvirtinta', comment, decidedAt: at(addDays(e.expenseDate, 1), 10) }],
  });
  const paid = (e: StoredExpense, reference: string): StoredExpense => ({
    ...approved(e, null),
    status: 'Apmoketa',
    paidAt: at(addDays(e.expenseDate, 3), 12),
    paymentReference: reference,
    paidByName: ACCOUNTANT,
  });
  const rejected = (e: StoredExpense, comment: string): StoredExpense => ({
    ...e,
    status: 'Atmesta',
    approvals: [{ id: e.id * 10, approverName: MANAGER.name, decision: 'Atmesta', comment, decidedAt: at(addDays(e.expenseDate, 1), 10) }],
  });

  const p = EMPLOYEE;
  return [
    sample(today, { id: 1, employee: p, vendorId: 1, projectId: 1, daysAgo: 2, amount: 58.4, description: 'Degalai kelionei pas klientą į Klaipėdą', receiptNumber: 'CK-2026-4471', withReceipt: true }),
    approved(sample(today, { id: 2, employee: p, vendorId: 10, projectId: 2, daysAgo: 5, amount: 24.8, description: 'Pietūs komandiruotės metu', receiptNumber: 'KU-2026-118', withReceipt: true }), 'Tvarkinga.'),
    rejected(sample(today, { id: 3, employee: p, vendorId: 13, projectId: 1, daysAgo: 8, amount: 15.6, description: 'Taksi', receiptNumber: 'KT-2026-0930', withReceipt: false }), 'Pridėkite kvito nuotrauką ir nurodykite kelionės tikslą.'),
    paid(sample(today, { id: 4, employee: p, vendorId: 19, projectId: 2, daysAgo: 12, amount: 89, description: 'Nakvynė susitikimui su klientu Kaune', receiptNumber: 'VN-2026-2207', withReceipt: true }), 'MK-2026-0042'),
    paid(sample(today, { id: 5, employee: p, vendorId: 3, projectId: 1, daysAgo: 20, amount: 61.2, description: 'Degalai kelionei į objektą', receiptNumber: 'NE-2026-7781', withReceipt: true }), 'MK-2026-0037'),
    sample(today, { id: 6, employee: RUTA, vendorId: 24, projectId: 2, daysAgo: 1, amount: 129.99, description: 'Klaviatūra ir pelė darbo vietai', receiptNumber: 'TC-2026-3305', withReceipt: true }),
    sample(today, { id: 7, employee: MANTAS, vendorId: 2, projectId: 1, daysAgo: 3, amount: 45.1, description: 'Degalai kelionei į sandėlį', receiptNumber: 'VI-2026-5120', withReceipt: true }),
  ];
}
