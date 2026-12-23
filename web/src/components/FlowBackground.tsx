import { useEffect, useId, useRef } from 'react';

// The money that flows behind the black top of every page: thin waves with glowing signs of different currencies on them.
// The drawing has a fixed size and holds on to the right edge; a narrow window shows a part of it.

const WIDTH = 1440;
const HEIGHT = 470;
const EDGE = 40; // the signs start and finish outside the drawing
const FROM = 0.3; // on the left are the words of the page, so the money begins to show only here
const WAVES = 5;

/** The height of a wave at x, from 0 on the left to 1 on the right. */
function waveY(wave: number, x: number): number {
  const base = HEIGHT * (0.3 + 0.17 * wave);
  return base + 34 * Math.sin(x * 5.4 + wave * 0.55 + 0.4) + 15 * Math.sin(x * 10.7 + wave * 1.3) - 54 * x * x;
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);
const px = (x: number) => (x * (WIDTH + 2 * EDGE) - EDGE).toFixed(1);

const waves = Array.from({ length: WAVES }, (_, wave) => `M${steps(120).map((x) => `${px(x)} ${waveY(wave, x).toFixed(1)}`).join('L')}`);

// Only signs that everybody takes for money at a glance: "Kč" or "kr" would look like stray letters.
// Different speeds and sizes, so the movement does not look mechanical
const signs = ['€', '$', '£', '€', '¥', '$', '€', '€', '¥', '€', '£', '€'].map((sign, i) => ({
  sign,
  size: (['near', 'far', 'middle', 'far'] as const)[i % 4] ?? 'far',
  wave: (i * 2) % WAVES,
  seconds: 34 + ((i * 7) % 24),
  start: FROM + 0.1 + 0.57 * ((0.21 + i * 0.618) % 1), // the golden ratio spreads them evenly
}));

/** One trip of a sign: it rides on the line, appears after the words and fades at the right edge. */
function trip(wave: number): Keyframe[] {
  return steps(40).map((x) => ({
    transform: `translate(${px(x)}px, ${waveY(wave, x).toFixed(1)}px) translate(-50%, -62%)`,
    opacity: Math.max(0, Math.min(1, (x - FROM) / 0.2, (1 - x) / 0.06 + 0.2)),
  }));
}

/** quiet – on the pages where people work: the same waves, only paler. */
export function FlowBackground({ quiet = false }: { quiet?: boolean }) {
  const drawing = useRef<HTMLDivElement>(null);
  const light = `${useId()}-light`;

  // Why not CSS offset-path: the browser would count every frame on the main thread, which took half of a slow phone's time.
  // A transform is moved by the graphics card, so the page itself does nothing.
  useEffect(() => {
    if (drawing.current === null || typeof drawing.current.animate !== 'function') return; // no animations in the test environment
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const trips = [...drawing.current.querySelectorAll('.flow-sign')].flatMap((element, i) => {
      const sign = signs[i];
      if (sign === undefined) return [];
      const animation = element.animate(trip(sign.wave), { duration: sign.seconds * 1000, iterations: Infinity });
      animation.currentTime = sign.start * sign.seconds * 1000;
      if (still) animation.pause(); // the visitor asked for less motion: the signs simply stand there
      return animation;
    });
    return () => trips.forEach((animation) => animation.cancel());
  }, []);

  return (
    // Decoration only, so it is hidden from screen readers
    <div className={quiet ? 'flow-bg is-quiet' : 'flow-bg'} aria-hidden="true">
      <div className="flow-drawing" ref={drawing}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} focusable="false">
          <defs>
            <linearGradient id={light} gradientUnits="userSpaceOnUse" x1="0" x2={WIDTH} y1="0" y2="0">
              <stop offset="0.18" stopColor="#3ddc97" stopOpacity="0" />
              <stop offset="0.52" stopColor="#3ddc97" stopOpacity="0.25" />
              <stop offset="0.8" stopColor="#3ddc97" stopOpacity="0.55" />
              <stop offset="1" stopColor="#3ddc97" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {waves.map((d) => (
            <path key={d} d={d} fill="none" stroke={`url(#${light})`} strokeWidth="1.4" />
          ))}
        </svg>
        {signs.map(({ sign, size }, i) => (
          <span key={i} className={`flow-sign is-${size}`}>
            {sign}
          </span>
        ))}
      </div>
    </div>
  );
}
