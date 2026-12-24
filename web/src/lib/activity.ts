// User activity: background requests without it do not extend the session, so a website left open signs out.

let lastActivity = Date.now();

// capture: the event is seen even if a component stops it; passive: scrolling stays smooth
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) {
    window.addEventListener(type, () => (lastActivity = Date.now()), { capture: true, passive: true });
  }
}

/** Has the user been idle for longer than this (50 s by default, a little less than the bell's minute)? */
export function isIdle(ms = 50_000, now = Date.now()): boolean {
  return now - lastActivity > ms;
}

/** Headers of a request: a background one (the user is idle) gets a mark for the server, others get nothing. */
export function backgroundHeaders(): Record<string, string> {
  return isIdle() ? { 'X-Background-Refresh': '1' } : {};
}
