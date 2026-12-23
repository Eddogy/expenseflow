import type { ReactNode } from 'react';

// Our own icons, drawn for this website; no library.
// They come from the logo: things are cut out of paper with scissors (straight ends, sharp corners, torn teeth like on
// a receipt), and marks – a tick, a cross, an arrow – are strokes of a pen, thick in the middle and thin at the end.
// Icons are decoration (aria-hidden): there is always text next to them.

// Three ways to use the colour of the text: a solid shape, a pale one under the lines, and lines themselves (the default)
const ink = { fill: 'currentColor', stroke: 'none' } as const;
const pale = { fill: 'currentColor', stroke: 'none', fillOpacity: 0.2 } as const;

/** The receipt of the logo: torn at the top and at the bottom. Statuses stand on it too. */
export const RECEIPT = 'M4.5 4.8 7 2.4l2.5 2.4L12 2.4l2.5 2.4L17 2.4l2.5 2.4v14.4L17 21.6l-2.5-2.4-2.5 2.4-2.5-2.4L7 21.6l-2.5-2.4Z';

// Strokes of a pen
export const TICK = 'M2.9 13.1 5.7 11c1.3 1.2 2.4 2.7 3.3 4.4C11.6 10.5 15.4 6.3 20.6 3l.9 1.2C16.3 8.6 12.4 14.2 10 21H8.2C7 17.9 5.3 15.3 2.9 13.1Z';
export const CROSS = 'M3.8 6 6.5 3.4c4.1 4.9 8.8 10.1 14.2 15.2l-1.5 1.7C13.6 15.7 8.5 11 3.8 6ZM18.5 3.2l1.8 1.5C15.4 9.5 10.7 14.9 6.5 20.9l-2.9-2.1C8.1 12.9 13.2 7.7 18.5 3.2Z';
const chevron = <path {...ink} d="M3.9 8.3 6.7 6.2 12 12.7l5.3-6.5 2.8 2.1L12 18.3Z" />;
const smallChevron = <path {...ink} d="M6.1 5.7 8.3 4l4.9 8-4.9 8-2.2-1.7L9.5 12Z" />;
const arrow = <path {...ink} d="M2.6 10.3 15.4 10.8 10.9 6.1 13.2 3.9 21.4 12l-8.2 8.1-2.3-2.2 4.5-4.7-12.8.5L4.2 12Z" />;
const turned = (degrees: number, drawing: ReactNode) => <g transform={`rotate(${degrees} 12 12)`}>{drawing}</g>;

// Icon name → drawing (24×24 grid). A new icon is a new line here.
const drawings = {
  tick: <path {...ink} d={TICK} />,
  close: <path {...ink} d={CROSS} />,
  plus: <path {...ink} d="M10.2 3h3.6l-.5 7.7 7.7-.5v3.6l-7.7-.5.5 7.7h-3.6l.5-7.7-7.7.5v-3.6l7.7.5Z" />,

  arrowRight: arrow,
  arrowLeft: turned(180, arrow),
  chevronDown: chevron,
  chevronRight: turned(-90, chevron),
  chevronLeft: turned(90, chevron),
  chevronsRight: <>{smallChevron}<g transform="translate(6.5)">{smallChevron}</g></>,
  chevronsLeft: turned(180, <>{smallChevron}<g transform="translate(6.5)">{smallChevron}</g></>),
  // Order of a column: down, up, not sorted yet
  sortDown: <path {...ink} d="M4.5 8.5h15L12 18.5Z" />,
  sortUp: <path {...ink} d="M4.5 15.5h15L12 5.5Z" />,
  sortBoth: <path {...ink} d="M5.5 10h13L12 2.5ZM5.5 14h13L12 21.5Z" />,

  // Paper
  receipt: (
    <>
      <path {...pale} d={RECEIPT} />
      <path d={RECEIPT} />
      <path d="M8.2 9.3h7.6M8.2 12.6h7.6M8.2 15.9h4" />
    </>
  ),
  // A receipt with the tick of a manager
  approve: (
    <>
      <path {...pale} d={RECEIPT} />
      <path d="M19.5 12.8v6.4L17 21.6l-2.5-2.4-2.5 2.4-2.5-2.4L7 21.6l-2.5-2.4V4.8L7 2.4l2.5 2.4L12 2.4l2.3 2.2" />
      <path {...ink} transform="translate(4.7 -.8) scale(.78)" d={TICK} />
    </>
  ),
  // All receipts: one behind another
  table: (
    <>
      <path d="M8 5V2.5h13v14.3h-2.5" />
      <path {...pale} d="M3 5.2h13V19l-2.2 2.5L11.7 19l-2.2 2.5L7.3 19l-2.1 2.5L3 19Z" />
      <path d="M3 5.2h13V19l-2.2 2.5L11.7 19l-2.2 2.5L7.3 19l-2.1 2.5L3 19Z" />
      <path d="M6.3 9.5h6.4M6.3 13h4" />
    </>
  ),
  // A report: months hang from a rail, as on the page itself
  report: (
    <>
      <path d="M2 4h20" />
      <path {...ink} d="M4 4h4v7.5l-2-1.6-2 1.6ZM10 4h4v17l-2-1.6-2 1.6ZM16 4h4v11.5l-2-1.6-2 1.6Z" />
    </>
  ),
  chart: (
    <>
      <path d="M2 4h20" />
      <path {...pale} d="M4 4h4v12.5l-2-1.6-2 1.6ZM16 4h4v7.5l-2-1.6-2 1.6Z" />
      <path {...ink} d="M10 4h4v17l-2-1.6-2 1.6Z" />
    </>
  ),
  // A page torn off a calendar
  calendar: (
    <>
      <path d="M3.5 5h17v14.5L17.7 21.7l-2.9-2.2L12 21.7l-2.8-2.2-2.9 2.2-2.8-2.2Z" />
      <path {...ink} d="M3.5 5h17v5h-17Z" />
      <path d="M8 2v3.5M16 2v3.5" />
      <path {...ink} d="M13.5 13h3.5v3.5h-3.5Z" />
    </>
  ),
  folder: (
    <>
      <path {...pale} d="M2.5 9.5h19V20h-19Z" />
      <path d="M2.5 4.5h7l2 2.8h10V20h-19ZM2.5 10.5h19" />
    </>
  ),

  // Money: a receipt goes into the wallet
  wallet: (
    <>
      <path d="M6 10V4.4l2-1.9 2 1.9 2-1.9 2 1.9 2-1.9 2 1.9V10" />
      <path {...pale} d="M2.5 10h19v11h-19Z" />
      <path d="M2.5 10h19v11h-19Z" />
      <path {...ink} d="M14 13.5h7.5v4H14l1.5-2Z" />
    </>
  ),
  // A shop with a striped awning
  store: (
    <>
      <path d="M4 11v10h16V11M9.5 21v-6h5v6" />
      <path {...ink} d="M4.5 3h3L6.6 10.5H2ZM10.5 3h3l.4 7.5h-3.8ZM16.5 3h3L22 10.5h-4.6Z" />
      <path d="M4.5 3.9h15" />
    </>
  ),
  // Home: a house with an open door
  dashboard: (
    <>
      <path {...pale} d="M4 10.5 12 3.8l8 6.7V21H4Z" />
      <path d="M1.8 12.3 12 3.7l10.2 8.6M4.5 10.5V21h15V10.5" />
      <path {...ink} d="M9.5 21v-6.5h5V21Z" />
    </>
  ),

  // People and access
  user: (
    <>
      <path {...ink} d="M12 2.5 16 5v4.5L12 12.5 8 9.5V5Z" />
      <path {...pale} d="M3.5 21.5 5.5 15 9 13.5l3 2.5 3-2.5 3.5 1.5 2 6.5Z" />
      <path d="M3.5 21 5.5 15 9 13.5l3 2.5 3-2.5 3.5 1.5 2 6Z" />
    </>
  ),
  users: (
    <>
      <path {...ink} d="M8.5 4 12 6.2v4L8.5 13 5 10.2v-4Z" />
      <path {...pale} d="M1.5 21.5 3 16l3-1.3 2.5 2.2L11 14.7l3 1.3 1.5 5.5Z" />
      <path d="M1.5 21 3 16l3-1.3 2.5 2.2L11 14.7l3 1.3 1.5 5Z" />
      <path {...ink} d="M14 3.3 16.2 2l3.3 2.2v3.9l-3.3 2.5L14 9V3.3ZM15.5 13l1.6-.7 3.9 1.7 1.5 5.5h-4.3L17 15Z" />
    </>
  ),
  shield: (
    <>
      <path {...pale} d="M12 2.3 20.5 5v7c0 4.7-3.5 7.9-8.5 9.9C7 19.9 3.5 16.7 3.5 12V5Z" />
      <path d="M12 2.3 20.5 5v7c0 4.7-3.5 7.9-8.5 9.9C7 19.9 3.5 16.7 3.5 12V5Z" />
      <path {...ink} transform="translate(5.5 5.3) scale(.54)" d={TICK} />
    </>
  ),
  logout: (
    <>
      <path d="M13 3.5h7.5v17H13" />
      <g transform="translate(-.6 4.8) scale(.6) rotate(180 12 12)">{arrow}</g>
    </>
  ),

  // Signals
  alert: (
    <>
      <path {...pale} d="M12 2.8 22.5 21h-21Z" />
      <path d="M12 3.5 21.7 20.5H2.3Z" />
      <path {...ink} d="M10.5 9h3l-.7 6h-1.6ZM10.8 16.3h2.4v2.3h-2.4Z" />
    </>
  ),
  bell: (
    <>
      <path {...pale} d="M4 17.5 6.2 14.5V9.7C6.2 6.2 8.5 4 12 4s5.8 2.2 5.8 5.7v4.8l2.2 3Z" />
      <path d="M12 4.2V1.8M4 17.5l2.2-3V9.7C6.2 6.2 8.5 4 12 4s5.8 2.2 5.8 5.7v4.8l2.2 3Z" />
      <path {...ink} d="M8.8 19.3h6.4L12 22.7Z" />
    </>
  ),
  history: (
    <>
      <path d="M4.6 7.3A9 9 0 1 1 3 12.5" />
      <path {...ink} d="M2.2 2.8 9.2 8.3 2.3 10.2ZM10.9 6.5h2.2l-.2 5 3.9 2.6-1.2 1.8-4.9-3.3Z" />
    </>
  ),

  // Tools
  pen: (
    <>
      <path d="M8.7 19.3 3.5 20.5l1.2-5.2L15.8 4.2l4 4Z" />
      <path {...ink} d="M15.8 2.8 21.2 8.2l-3 3-5.4-5.4ZM3 21l.9-4 3.1 3.1Z" />
    </>
  ),
  // The menu: lines of a receipt
  menu: <path d="M3 6h18M3 12h18M3 18h11" strokeWidth="2.4" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9.3" />
      <path d="M2.7 12h18.6M12 2.7C8.2 6.9 8.2 17.1 12 21.3 15.8 17.1 15.8 6.9 12 2.7Z" />
    </>
  ),
  sun: (
    <>
      <circle {...ink} cx="12" cy="12" r="4.6" />
      <path {...ink} d="M10.5 5 12 1l1.5 4ZM10.5 19l1.5 4 1.5-4ZM5 10.5 1 12l4 1.5ZM19 10.5l4 1.5-4 1.5ZM6 8.2 4.2 4.2 8.2 6ZM15.8 6l4-1.8L18 8.2ZM18 15.8l1.8 4-4-1.8ZM8.2 18l-4 1.8 1.8-4Z" />
    </>
  ),
  moon: (
    <>
      <path {...pale} d="M13.5 3C9.5 5.5 9 13 15 16.5c2 1.1 4 1.2 5.5.7C18.5 20.2 15.5 21.5 12 21.5 6.8 21.5 2.5 17.3 2.5 12c0-5 4-9 11-9Z" />
      <path d="M13.5 3C9.5 5.5 9 13 15 16.5c2 1.1 4 1.2 5.5.7C18.5 20.2 15.5 21.5 12 21.5 6.8 21.5 2.5 17.3 2.5 12c0-5 4-9 11-9Z" />
    </>
  ),
  eye: (
    <>
      <path d="M1.5 12C4.5 7.5 8 5.3 12 5.3S19.5 7.5 22.5 12c-3 4.5-6.5 6.7-10.5 6.7S4.5 16.5 1.5 12Z" />
      <path {...ink} d="M12 8.2a3.8 3.8 0 1 0 3.8 3.8H12Z" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M1.5 12C4.5 7.5 8 5.3 12 5.3S19.5 7.5 22.5 12c-3 4.5-6.5 6.7-10.5 6.7S4.5 16.5 1.5 12Z" />
      <path {...ink} d="M3.2 2.8 5.2 1.2C9.8 7.6 15.2 14.6 21.3 21.5l-1.2 1.2C13.8 16.8 8 10 3.2 2.8Z" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof drawings;

/** One icon. The size comes from the class "icon" (base.css), the colour from the text next to it. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `icon ${className}` : 'icon'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeMiterlimit="10" aria-hidden="true" focusable="false">
      {drawings[name]}
    </svg>
  );
}
