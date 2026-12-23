import { useEffect, useId, useState } from 'react';

// The logo: a green tile with a white receipt and a cut-out letter E.
// In the menu bar the lowest bar of the E shrinks every 14 s (E → F, "Flow"), so it is drawn separately.

const REST_MS = 14_000;
const LIT_MS = 1_500;

// 1) The outline of the receipt with torn edges at the top and bottom
const receiptOutline =
  'M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11' + // top, from left to right
  'V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z'; // bottom, from right to left

// 2) The F part of the letter is a hole in the receipt (E = F + the lowest bar)
const letterF = 'M21 15H42V21H27V24H37V30H27V39H21Z';

// 3) The barcode
const barcode =
  'M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z';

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

  // Unique gradient ids: a page can have several logos
  const id = useId();
  const fill = `${id}-fill`;
  return (
    <span className={lit ? 'logo is-lit' : 'logo'}>
      <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          {/* userSpaceOnUse: the bar of the E gets the same colour as the tile at that place */}
          <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64">
            <stop offset="0" stopColor="#3ddc97" />
            <stop offset="0.5" stopColor="#1aae72" />
            <stop offset="1" stopColor="#0b7f56" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${fill})`} />
        {/* evenodd: the F and the barcode are holes */}
        <path className="logo-paper" fillRule="evenodd" d={`${receiptOutline} ${letterF} ${barcode}`} />
        {/* 4) The lowest bar of the E is a separate rectangle, so that it can be animated */}
        <rect className="logo-e-foot" x="27" y="33" width="15" height="6" fill={`url(#${fill})`} />
      </svg>
      <span className="logo-text">
        Expense<b>Flow</b>
      </span>
    </span>
  );
}
