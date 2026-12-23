import { describe, expect, it } from 'vitest';
import { emptyTripForm, endsAfterStart, toTripRequest, tripDates } from './tripFormValues.ts';

const filled = { ...emptyTripForm, countryCode: 'LV', from: '2026-10-05', leftAt: '730', to: '2026-10-06', backAt: '19:00', projectId: '4', purpose: '  Meeting in Riga ' };

describe('the trip form', () => {
  it('is calculated only when everything is filled in', () => {
    expect(tripDates({ ...filled, backAt: '' })).toBeNull();
    expect(tripDates({ ...filled, to: '2026-02-30' })).toBeNull();
    expect(tripDates(filled)).toEqual({ countryCode: 'LV', from: '2026-10-05', leftAt: '07:30:00', to: '2026-10-06', backAt: '19:00:00' });
  });

  it('knows which way the time goes', () => {
    const dates = { countryCode: 'LV', from: '2026-10-05', leftAt: '07:30:00', to: '2026-10-05', backAt: '19:00:00' };
    expect(endsAfterStart(dates)).toBe(true);
    expect(endsAfterStart({ ...dates, backAt: '07:30:00' })).toBe(false);
    expect(endsAfterStart({ ...dates, to: '2026-10-04' })).toBe(false);
  });

  it('sends a trimmed purpose', () => expect(toTripRequest(filled)).toMatchObject({ projectId: 4, purpose: 'Meeting in Riga' }));
});
