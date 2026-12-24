import { useEffect, useId, useState } from 'react';

// The logo: a receipt thrown on a green tile, a little tilted, with the letter E and the line of the total under it.
// In the menu bar the lowest bar of the E shrinks every 14 s (E → F, "Flow"), so it is drawn separately.

const REST_MS = 14_000;
const LIT_MS = 1_500;

const paper = 'M16 11a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v40.5l-4 5-4-5-4 5-4-5-4 5-4-5-4 5-4-5Z'; // torn at the bottom
const letterF = 'M22.5 14.5h19v5h-14v3.5h11v5h-11v8.5h-5Z'; // E = F + the lowest bar

/** live – on the menu bar: from time to time E turns into F and "Flow" lights up. */
export function Logo({ live = false }: { live?: boolean }) {
  const [lit, setLit] = useState(false);
  // Why not an endless CSS animation: the browser would redo its work on every frame, also while nothing changes
  useEffect(() => {
    if (!live) return;
    let off: number | undefined;
    const on = window.setInterval(() => {
      setLit(true);
      off = window.setTimeout(() => setLit(false), LIT_MS);
    }, REST_MS);
    return () => {
      window.clearInterval(on);
      window.clearTimeout(off);
    };
  }, [live]);

  const fill = `${useId()}-fill`; // unique: a page can have several logos
  return (
    <span className={lit ? 'logo is-lit' : 'logo'}>
      <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64">
            <stop offset="0" stopColor="#3ddc97" />
            <stop offset="0.5" stopColor="#1aae72" />
            <stop offset="1" stopColor="#0b7f56" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="15" fill={`url(#${fill})`} />
        <g transform="rotate(-8 32 32)">
          <path className="logo-shadow" d={paper} transform="translate(3.5 3)" />
          <path className="logo-paper" d={paper} />
          <g className="logo-ink">
            <path d={letterF} />
            <rect className="logo-e-foot" x="27" y="31.5" width="14.5" height="5" />
            <rect className="logo-line" x="22.5" y="41" width="10" height="4" rx="1.4" />
            <rect x="35.5" y="41" width="6" height="4" rx="1.4" />
          </g>
        </g>
      </svg>
      <span className="logo-text">
        Expense<b>Flow</b>
      </span>
    </span>
  );
}
