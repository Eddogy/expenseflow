// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { backgroundHeaders, isIdle } from './activity.ts';

// Varpelio foninis atnaujinimas: kai naudotojas nieko nedaro, užklausa pažymima foninė (serveris sesijos nepratęsia)
describe('activity', () => {
  it('iškart po veiksmo – ne foninė užklausa', () => {
    window.dispatchEvent(new KeyboardEvent('keydown'));
    expect(isIdle()).toBe(false);
    expect(backgroundHeaders()).toEqual({});
  });

  it('po minutės be veiksmų – foninė', () => {
    window.dispatchEvent(new KeyboardEvent('keydown'));
    expect(isIdle(50_000, Date.now() + 60_000)).toBe(true);
  });
});
