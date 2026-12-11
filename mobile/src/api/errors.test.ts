import { ApiError, errorMessage, isNetworkError, NetworkError, toApiError } from './errors';

function response(status: number): Response {
  return new Response(null, { status });
}

describe('toApiError', () => {
  it('serverio „detail“ turi pirmenybę prieš mūsų tekstą', () => {
    const error = toApiError(response(409), { detail: 'Tokia išlaida jau pateikta.' });
    expect(error.message).toBe('Tokia išlaida jau pateikta.');
    expect(error.status).toBe(409);
  });

  it('be „detail“ – lietuviškas tekstas pagal kodą', () => {
    expect(toApiError(response(401), undefined).message).toBe('Sesija baigėsi – prisijunkite iš naujo.');
    expect(toApiError(response(503), undefined).message).toBe('Serverio klaida – bandykite vėliau.');
  });

  it('laukų vardai: „$.amount“ ir „Expense.VendorId“ → „amount“, „vendorId“', () => {
    const error = toApiError(response(400), { errors: { '$.amount': ['Per didelė.'], 'Expense.VendorId': ['Privaloma.'] } });
    expect(error.fieldErrors).toEqual({ amount: ['Per didelė.'], vendorId: ['Privaloma.'] });
  });
});

describe('errorMessage ir isNetworkError', () => {
  it('ryšio klaida rodoma kaip „Nėra ryšio“, o ne „nenumatyta“', () => {
    expect(errorMessage(new NetworkError())).toContain('Nėra ryšio');
    expect(isNetworkError(new NetworkError())).toBe(true);
  });

  it('serverio klaida nėra ryšio klaida', () => {
    expect(isNetworkError(new ApiError(500, 'x'))).toBe(false);
  });

  it('nežinoma klaida – bendras tekstas', () => {
    expect(errorMessage('keista')).toBe('Įvyko nenumatyta klaida.');
  });
});
