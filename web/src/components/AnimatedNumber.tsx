import { useEffect, useState } from 'react';

// The number rolls up from 0; a screen reader gets the final value at once.
export function AnimatedNumber({ value, format, animate, delay = 0 }: { value: number; format: (v: number) => string; animate: boolean; delay?: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(Math.max((now - start) / 900, 0), 1);
      setShown(value * (1 - (1 - progress) ** 4)); // ease-out: starts fast, ends slowly
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, animate, delay]);

  return <span aria-label={format(value)}>{format(animate ? shown : value)}</span>;
}
