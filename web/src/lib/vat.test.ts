import { describe, expect, it } from 'vitest';
import { cashReceiptLimit, defaultVatRate, invoiceRecommended, maxVat, vatFromGross } from './vat.ts';

// PVM testai: atsakymai apskaičiuoti ranka – suma × tarifas / (100 + tarifas), apvalinama „nuo nulio“
describe('vatFromGross', () => {
  it('12,10 € ir 21 % → 2,10 €', () => expect(vatFromGross(12.1, 21)).toBe(2.1));
  it('0,42 € ir 12 % → 0,05 € (0,045 apvalinama į viršų)', () => expect(vatFromGross(0.42, 12)).toBe(0.05));
  it('105 € ir 5 % → 5,00 €', () => expect(vatFromGross(105, 5)).toBe(5));
  it('tarifas 0 → PVM 0', () => expect(vatFromGross(50, 0)).toBe(0));
  it('neigiama ar nulinė suma → 0', () => expect(vatFromGross(0, 21)).toBe(0));
});

describe('maxVat ir numatytasis tarifas', () => {
  it('didžiausias PVM – pagal 21 %', () => expect(maxVat(121)).toBe(21));
  it('apgyvendinimui – 12 %, kitoms – 21 %', () => {
    expect(defaultVatRate('Apgyvendinimas')).toBe(12);
    expect(defaultVatRate('Maitinimas')).toBe(21);
  });
});

describe('R14 – kasos kvito riba', () => {
  it('degalams 150 €, kitoms 100 €', () => {
    expect(cashReceiptLimit('Degalai')).toBe(150);
    expect(cashReceiptLimit('Maitinimas')).toBe(100);
  });
  it('kasos kvitas 160 € degalams – reikia sąskaitos', () => expect(invoiceRecommended('KasosKvitas', 'Degalai', 160)).toBe(true));
  it('lygiai ant ribos (100 €) – dar gerai', () => expect(invoiceRecommended('KasosKvitas', 'Maitinimas', 100)).toBe(false));
  it('PVM sąskaita faktūra – įspėjimo nėra', () => expect(invoiceRecommended('PvmSaskaitaFaktura', 'Iranga', 500)).toBe(false));
});
