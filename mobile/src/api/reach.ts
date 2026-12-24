import { askDemonstration, isDemonstration } from '@/demo/server';

/** Every request leaves the app here: to the server of the company or, when there is no company, to the one inside the phone. */
export function reach(input: Request | string, init?: RequestInit): Promise<Response> {
  return isDemonstration(typeof input === 'string' ? input : input.url) ? askDemonstration(input, init) : fetch(input, init);
}
