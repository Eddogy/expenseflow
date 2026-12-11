import { parseReceipt, type KnownVendor } from './receiptParser';

// Pardavėjai kaip formos sąraše (PVM kodai – pavyzdiniai).
const vendors: KnownVendor[] = [
  { id: 1, name: 'Circle K Kaunas Savanorių', vatCode: 'LT100003914215' },
  { id: 2, name: 'Hesburger Kaunas', vatCode: 'LT112233445517' },
  { id: 3, name: 'Čili pica Kaunas', vatCode: 'LT221133557719' },
];

// Tipiškas degalinės kasos kvitas taip, kaip jį grąžina ML Kit (blokai su eilutėmis, lietuviškos raidės dalinai prarastos).
const fuelReceipt = [
  'UAB CIRCLE K LIETUVA\nSavanoriu pr. 200, Kaunas\nPVM kodas LT100003914215',
  'Kvito Nr. 0412',
  '95 benzinas 30,12 L x 1,659\n49,97',
  'PVM 21%  8,67',
  'MOKETI 49,97',
  'Grynais 50,00\nGraza 0,03',
  '2026-12-03 17:45',
];

describe('parseReceipt', () => {
  it('suma – iš eilutės „Mokėti“, ne grynieji ir ne PVM', () => {
    expect(parseReceipt(fuelReceipt, vendors).amount).toBe(49.97);
  });

  it('pardavėjas – pagal PVM kodą, nors pavadinimas čeke kitoks', () => {
    expect(parseReceipt(fuelReceipt, vendors).vendorId).toBe(1);
  });

  it('data yyyy-MM-dd ir dokumento numeris po „Nr.“', () => {
    const guess = parseReceipt(fuelReceipt, vendors);
    expect(guess.date).toBe('2026-12-03');
    expect(guess.receiptNumber).toBe('0412');
  });

  it('suma kitoje eilutėje po „Iš viso“, data dd.MM.yyyy, pardavėjas – pagal pavadinimą', () => {
    const guess = parseReceipt(['HESBURGER', 'Mėsainis 5,90', 'Gėrimas 2,10', 'IŠ VISO', '8,00', '04.12.2026 12:31'], vendors);
    expect(guess.amount).toBe(8);
    expect(guess.date).toBe('2026-12-04');
    expect(guess.vendorId).toBe(2);
  });

  it('be užrašo „Mokėti“ – didžiausia suma; tūkstančiai su tarpu', () => {
    expect(parseReceipt(['Nesuprastas čekis', 'Prekė 12,40', 'Prekė 1 234,50'], vendors).amount).toBe(1234.5);
  });

  it('nieko neatpažinus – visur null, o neegzistuojanti data atmetama', () => {
    const guess = parseReceipt(['Ačiū, kad apsipirkote', '2026-02-31'], []);
    expect(guess).toEqual({ amount: null, date: null, vendorId: null, vendorText: 'Ačiū, kad apsipirkote', receiptNumber: null });
  });
});
