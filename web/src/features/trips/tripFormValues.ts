import type { PerDiem, TripDates, TripRequest } from '../../api/types.ts';
import { parseIso } from '../../lib/dates.ts';
import { parseTime, shortTime } from '../../lib/time.ts';

export interface TripFormValues {
  countryCode: string;
  from: string;
  leftAt: string;
  to: string;
  backAt: string;
  projectId: string;
  purpose: string;
}

export const emptyTripForm: TripFormValues = { countryCode: '', from: '', leftAt: '', to: '', backAt: '', projectId: '', purpose: '' };

export function tripFormFrom(trip: PerDiem, projectId: number, purpose: string): TripFormValues {
  return { countryCode: trip.countryCode, from: trip.from, leftAt: shortTime(trip.leftAt), to: trip.to, backAt: shortTime(trip.backAt), projectId: String(projectId), purpose };
}

/** Where and when, once all of it is filled in; until then null and nothing is calculated. */
export function tripDates(v: Pick<TripFormValues, 'countryCode' | 'from' | 'leftAt' | 'to' | 'backAt'>): TripDates | null {
  const leftAt = parseTime(v.leftAt);
  const backAt = parseTime(v.backAt);
  if (v.countryCode === '' || parseIso(v.from) === null || parseIso(v.to) === null || leftAt === null || backAt === null) return null;
  return { countryCode: v.countryCode, from: v.from, leftAt: `${leftAt}:00`, to: v.to, backAt: `${backAt}:00` };
}

/** Is the way back later than the departure? ISO dates and times compare correctly as text. */
export const endsAfterStart = (d: TripDates) => `${d.from} ${d.leftAt}` < `${d.to} ${d.backAt}`;

export function toTripRequest(v: TripFormValues): TripRequest | null {
  const dates = tripDates(v);
  return dates && { dates, projectId: Number(v.projectId), purpose: v.purpose.trim() };
}
