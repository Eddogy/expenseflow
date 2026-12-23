// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { backgroundHeaders, isIdle } from './activity.ts';

// The background refresh of the bell: when the user is idle, the request is marked as background (the server does not extend the session)
describe('activity', () => {
  it('right after an action it is not a background request', () => {
    window.dispatchEvent(new KeyboardEvent('keydown'));
    expect(isIdle()).toBe(false);
    expect(backgroundHeaders()).toEqual({});
  });

  it('after a minute without actions it is a background request', () => {
    window.dispatchEvent(new KeyboardEvent('keydown'));
    expect(isIdle(50_000, Date.now() + 60_000)).toBe(true);
  });
});
