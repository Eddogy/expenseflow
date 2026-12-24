import { ApiError, errorMessage, isNetworkError, NetworkError, toApiError } from './errors';

function response(status: number): Response {
  return new Response(null, { status });
}

describe('toApiError', () => {
  it("the server's \"detail\" goes before our own text", () => {
    const error = toApiError(response(409), { detail: 'This expense has already been submitted.' });
    expect(error.message).toBe('This expense has already been submitted.');
    expect(error.status).toBe(409);
  });

  it('without "detail": a text by the status code', () => {
    expect(toApiError(response(401), undefined).message).toBe('Your session has ended. Sign in again.');
    expect(toApiError(response(503), undefined).message).toBe('Server error. Try again later.');
  });

  it('field names: "$.amount" and "Expense.VendorId" become "amount" and "vendorId"', () => {
    const error = toApiError(response(400), { errors: { '$.amount': ['Too large.'], 'Expense.VendorId': ['Required.'] } });
    expect(error.fieldErrors).toEqual({ amount: ['Too large.'], vendorId: ['Required.'] });
  });
});

describe('errorMessage and isNetworkError', () => {
  it('a connection error reads "No connection", not "unexpected"', () => {
    expect(errorMessage(new NetworkError())).toContain('No connection');
    expect(isNetworkError(new NetworkError())).toBe(true);
  });

  it('a server error is not a connection error', () => {
    expect(isNetworkError(new ApiError(500, 'x'))).toBe(false);
  });

  it('an unknown error gets the general text', () => {
    expect(errorMessage('keista')).toBe('An unexpected error occurred.');
  });
});
