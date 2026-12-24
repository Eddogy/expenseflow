import { isBlurred, parseReceipt, type KnownVendor } from './receiptParser';

// Vendors as in the list of the form (the VAT codes are examples).
const vendors: KnownVendor[] = [
  { id: 1, name: 'Oktana, UAB', vatCode: 'LT100003914215' },
  { id: 2, name: 'Greitas kąsnis, UAB', vatCode: 'LT112233445517' },
  { id: 3, name: 'Picos kampas, UAB', vatCode: 'LT221133557719' },
];

// A typical petrol station receipt the way ML Kit returns it (blocks with lines, some Lithuanian letters lost).
const fuelReceipt = [
  'OKTANA\nSavanoriu pr. 418, Kaunas\nPVM kodas LT100003914215',
  'Kvito Nr. 0412',
  '95 benzinas 30,12 L x 1,659\n49,97',
  'PVM 21%  8,67',
  'MOKETI 49,97',
  'Grynais 50,00\nGraza 0,03',
  '2026-12-03 17:45',
];

describe('parseReceipt', () => {
  it('the amount comes from the "Mokėti" line, not from the cash or the VAT', () => {
    expect(parseReceipt(fuelReceipt, vendors).amount).toBe(49.97);
  });

  it('the vendor is found by its VAT number, although the receipt has another name', () => {
    expect(parseReceipt(fuelReceipt, vendors).vendorId).toBe(1);
  });

  it('our company is the buyer: by its VAT number, also with a misread digit, or by its name', () => {
    const us = { name: 'Logitera, UAB', vatCode: 'LT100058225816' };
    const read = (...lines: string[]) => parseReceipt([...fuelReceipt, ...lines], vendors, us).namesCompany;
    expect(read('Pirkejo PVM kodas: LT100058225816')).toBe(true);
    expect(read('Pirkejo PVM kodas: LT1000S8225816')).toBe(true);
    expect(read('Pirkėjas: Logitera, UAB')).toBe(true);
    expect(read()).toBe(false);
    expect(read('Logitera')).toBe(false); // somebody has written it by hand
    expect(read('Pirkėjas: Kita įmonė, UAB', 'Pirkejo PVM kodas: LT100071234517')).toBe(false);
  });

  it('the date yyyy-MM-dd and the document number after "Nr."', () => {
    const guess = parseReceipt(fuelReceipt, vendors);
    expect(guess.date).toBe('2026-12-03');
    expect(guess.receiptNumber).toBe('0412');
  });

  it('the amount on the line after "Iš viso", the date dd.MM.yyyy, the vendor by its name', () => {
    const guess = parseReceipt(['GREITAS KĄSNIS', 'Mėsainis 5,90', 'Gėrimas 2,10', 'IŠ VISO', '8,00', '04.12.2026 12:31'], vendors);
    expect(guess.amount).toBe(8);
    expect(guess.date).toBe('2026-12-04');
    expect(guess.vendorId).toBe(2);
  });

  // The layout of a real supermarket receipt (2026); the shop, the card and the numbers are invented.
  const supermarketReceipt = [
    'Krautuvėlė, UAB\nPavyzdžio g. 1, Kaunas, Kasa Nr. 105\nPVM mokėtojo kodas LT221133557719',
    'Kvitas bazėje: 103/676',
    'Mineralinis vanduo 0,70 A\nPET (depozitinis) 0,10 EUR\n0,10 X 2 vnt. 0,20\nNuolaida prekei: riešutai -1,60 A',
    'Sutaupėte 3,76\nTarpinė suma 31,34',
    'Be PVM PVM Su PVM\nA= 21,00% 22,55 4,73 27,28\nDepozitas/įmoka 0,30',
    'Kvito suma 27,58\nMokėtina suma 27,58\nMokėta negrynaisiais 27,58',
    'Iš viso lojalumo pinigų už kvitą 0,27',
    'MOKĖJIMAS KORTELE\nDOKUMENTO NR 111111-261223000000\nKVITO NR 222222\nTERMINAL ID 33333333\nSUMA: 27,58 EUR\nRRN: 444444444444',
    'Inv. Nr. 5555-5555-5555-5555',
    'Informacija kvito patikrinimui\nDokumento numeris: 93497\nSaugos modulio numeris: SM-000000001',
    '2026-12-23 14:28:02',
  ];

  it('a supermarket receipt: the number of the document and not of the card terminal, the amount after the discounts', () => {
    const guess = parseReceipt(supermarketReceipt, vendors);
    expect(guess).toMatchObject({ amount: 27.58, date: '2026-12-23', vendorId: 3, receiptNumber: '93497' });
  });

  it('the labels and the amounts read as two columns: loyalty points are not taken for the amount', () => {
    const columns = ['Kvito suma\nMokėtina suma\nMokėta negrynaisiais', 'Iš viso lojalumo pinigų už kvitą 0,27', '27,28\n0,30\n27,58\n27,58'];
    expect(parseReceipt(columns, vendors).amount).toBe(27.58);
  });

  it('a small receipt: the VAT rate is larger than the amount, but it is not money', () => {
    const small = ['Mokėtina suma', 'A=21,00%', 'Be PVM\n2,49', 'PVM\n0,52', '3,01', '3,01', '3,01'];
    expect(parseReceipt(small, vendors).amount).toBe(3.01);
  });

  it('one amount is misread as a larger one: the amount that adds up with its VAT wins', () => {
    const misread = ['Mokėtina suma', 'Be PVM\n49,63', 'PVM\n10,42', '68,05', '60,05'];
    expect(parseReceipt(misread, vendors).amount).toBe(60.05);
  });

  it('a stray space in the date, and one misread digit among three dates', () => {
    expect(parseReceipt(['2026-11 -27 09:03'], vendors).date).toBe('2026-11-27');
    expect(parseReceipt(['2026-12-22 08:15', '2026-12-23 08:15', '2026-12-23'], vendors).date).toBe('2026-12-23');
  });

  it('one misread digit in the VAT number still finds the vendor, three do not', () => {
    expect(parseReceipt(['PVM kodas LTI00003914215'], vendors).vendorId).toBe(1);
    expect(parseReceipt(['PVM kodas LT100003999915'], vendors).vendorId).toBeNull();
  });

  it('a misread digit of the century is corrected, but a proper date comes first', () => {
    expect(parseReceipt(['Kvito Nr. 812/044', '2926-12-22 12:26'], vendors).date).toBe('2026-12-22');
    expect(parseReceipt(['Kvito Nr. 812/044', '2926-12-22', '2026-12-23'], vendors).date).toBe('2026-12-23');
    expect(parseReceipt(['Kvito Nr. 812/044', '1926-12-22'], vendors).date).toBeNull(); // two digits are wrong: better empty than guessed
    expect(isBlurred(parseReceipt(['2926-12-22 12:26'], vendors))).toBe(true); // no number either: such a date does not prove a sharp photo
  });

  it('neither the date nor the number was read: the photo is blurred', () => {
    expect(isBlurred(parseReceipt(['Nokètina suma', '58,68'], vendors))).toBe(true);
    expect(isBlurred(parseReceipt(fuelReceipt, vendors))).toBe(false);
  });

  it('the end of the card slip is not recognised: the number at the bottom is still found', () => {
    const unclear = supermarketReceipt.map((block) => block.replace('RRN: 444444444444', 'R?N'));
    expect(parseReceipt(unclear, vendors).receiptNumber).toBe('93497');
  });

  it('the number of the till is not the number of the receipt', () => {
    expect(parseReceipt(['Kasa Nr. 105', '2026-12-23'], vendors).receiptNumber).toBeNull();
  });

  it('without the word "Mokėti": the largest amount, with a space in thousands', () => {
    expect(parseReceipt(['Nesuprastas čekis', 'Prekė 12,40', 'Prekė 1 234,50'], vendors).amount).toBe(1234.5);
  });

  it('nothing recognized: null everywhere, and a date that does not exist is refused', () => {
    const guess = parseReceipt(['Ačiū, kad apsipirkote', '2026-02-31'], []);
    expect(guess).toEqual({ amount: null, date: null, vendorId: null, vendorText: 'Ačiū, kad apsipirkote', receiptNumber: null, namesCompany: false });
  });
});
