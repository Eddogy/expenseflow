import { useEffect, useRef } from 'react';

// The background of a header: thin waves with money signs of different countries floating on them.

const waves = [
  'M0 70C245 35 415 100 640 55S880 15 980 30',
  'M0 110C185 65 390 150 590 90S860 35 980 65',
  'M0 150C200 105 370 200 560 135S860 75 980 105',
  'M0 190C220 160 390 225 610 178S880 130 980 150',
];

// Which wave a sign rides on, how long one trip takes and where on the wave it begins.
// Different speeds and places, so the movement does not look mechanical.
const signs = [
  { sign: '€', wave: 0, seconds: 46, start: 0.72 },
  { sign: '$', wave: 1, seconds: 58, start: 0.54 },
  { sign: 'zł', wave: 2, seconds: 52, start: 0.88 },
  { sign: '£', wave: 3, seconds: 64, start: 0.61 },
  { sign: 'kr', wave: 0, seconds: 46, start: 0.4 },
  { sign: '¥', wave: 1, seconds: 58, start: 0.93 },
  { sign: 'Kč', wave: 2, seconds: 52, start: 0.47 },
  { sign: '€', wave: 3, seconds: 64, start: 0.82 },
];

const fewerSigns = signs.filter((_, i) => i % 2 === 0); // for working pages

const STEPS = 24; // straight pieces of one trip: enough for the wave to look round

/** The trip of a sign along its wave: it stands on the line (its bottom edge touches the wave) and stays upright. */
function trip(wave: SVGPathElement): Keyframe[] {
  const length = wave.getTotalLength();
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const { x, y } = wave.getPointAtLength((length * i) / STEPS);
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -120%)` };
  });
}

/** quiet – for working pages: paler and fewer signs, so that it does not distract from tables and forms. */
export function FlowBackground({ quiet = false }: { quiet?: boolean }) {
  const drawing = useRef<HTMLDivElement>(null);
  const shown = quiet ? fewerSigns : signs;

  // Why not CSS offset-path: the browser would count every frame on the main thread, which took half of a slow phone's time.
  // A transform is moved by the graphics card, so the page itself does nothing.
  useEffect(() => {
    if (drawing.current === null || typeof drawing.current.animate !== 'function') return; // no animations in the test environment
    const paths = drawing.current.querySelectorAll('path');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const elements = drawing.current.querySelectorAll('.flow-sign');
    const trips = shown.flatMap(({ wave, seconds, start }, i) => {
      const path = paths[wave];
      const element = elements[i];
      if (path === undefined || element === undefined) return [];
      const animation = element.animate(trip(path), { duration: seconds * 1000, iterations: Infinity });
      animation.currentTime = start * seconds * 1000;
      if (still) animation.pause(); // the visitor asked for less motion: the signs simply stand there
      return animation;
    });
    return () => trips.forEach((animation) => animation.cancel());
  }, [shown]);

  return (
    // Decoration only, so it is hidden from screen readers
    <div className={quiet ? 'flow-bg is-quiet' : 'flow-bg'} aria-hidden="true">
      <div className="flow-drawing" ref={drawing}>
        <svg viewBox="0 0 980 240" focusable="false">
          {waves.map((d) => (
            <path key={d} className="flow-rail" d={d} />
          ))}
        </svg>
        {shown.map(({ sign, wave, start }) => (
          <span key={`${wave} ${start}`} className="flow-sign">
            {sign}
          </span>
        ))}
      </div>
    </div>
  );
}
