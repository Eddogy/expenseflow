import { describe, expect, it } from 'vitest';
import { parseTime } from './time.ts';

describe('parseTime', () => {
  it.each([
    ['7', '07:00'],
    ['730', '07:30'],
    ['0730', '07:30'],
    ['7.30', '07:30'],
    [' 21:05 ', '21:05'],
    ['0:00', '00:00'],
  ])('%s is %s', (typed, expected) => expect(parseTime(typed)).toBe(expected));

  it.each(['', '24:00', '12:60', '7:5', 'noon', '12:30:00'])('"%s" is not a time', (typed) => expect(parseTime(typed)).toBeNull());
});
