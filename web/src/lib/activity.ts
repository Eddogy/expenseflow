// Naudotojo veikla: foninės užklausos be veiklos nepratęsia sesijos, kad palikta svetainė atsijungtų.

let lastActivity = Date.now();

// capture – įvykis pagaunamas, net jei komponentas sustabdo jo plitimą; passive – slinkimas nestringa
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) {
    window.addEventListener(type, () => (lastActivity = Date.now()), { capture: true, passive: true });
  }
}

/** Ar naudotojas nieko nedarė ilgiau nei nurodyta (numatyta – 50 s, šiek tiek mažiau už varpelio minutę). */
export function isIdle(ms = 50_000, now = Date.now()): boolean {
  return now - lastActivity > ms;
}

/** Antraštės užklausai: foninei (naudotojas nieko nedaro) – žymė serveriui, kitaip – nieko. */
export function backgroundHeaders(): Record<string, string> {
  return isIdle() ? { 'X-Background-Refresh': '1' } : {};
}
