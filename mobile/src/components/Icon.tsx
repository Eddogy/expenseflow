import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

// Our own icons, the same drawings as on the website (web/src/components/Icon.tsx); no library.
// Things are cut out of paper with scissors (straight ends, sharp corners), and marks – a tick, a cross, an arrow –
// are strokes of a pen, thick in the middle and thin at the end.
// Icons are decoration: there is always text next to them, or the button has a label for the screen reader.

// Three ways to use the colour: a solid shape, a pale one under the lines, and lines themselves (the default)
const ink = { fill: 'currentColor', stroke: 'none' } as const;
const pale = { fill: 'currentColor', stroke: 'none', fillOpacity: 0.2 } as const;

const TICK = 'M2.9 13.1 5.7 11c1.3 1.2 2.4 2.7 3.3 4.4C11.6 10.5 15.4 6.3 20.6 3l.9 1.2C16.3 8.6 12.4 14.2 10 21H8.2C7 17.9 5.3 15.3 2.9 13.1Z';
const CROSS = 'M3.8 6 6.5 3.4c4.1 4.9 8.8 10.1 14.2 15.2l-1.5 1.7C13.6 15.7 8.5 11 3.8 6ZM18.5 3.2l1.8 1.5C15.4 9.5 10.7 14.9 6.5 20.9l-2.9-2.1C8.1 12.9 13.2 7.7 18.5 3.2Z';
const RECEIPT = 'M4.5 4.8 7 2.4l2.5 2.4L12 2.4l2.5 2.4L17 2.4l2.5 2.4v14.4L17 21.6l-2.5-2.4-2.5 2.4-2.5-2.4L7 21.6l-2.5-2.4Z';
const chevron = <Path {...ink} d="M3.9 8.3 6.7 6.2 12 12.7l5.3-6.5 2.8 2.1L12 18.3Z" />;
const arrow = <Path {...ink} d="M2.6 10.3 15.4 10.8 10.9 6.1 13.2 3.9 21.4 12l-8.2 8.1-2.3-2.2 4.5-4.7-12.8.5L4.2 12Z" />;
const turned = (degrees: number, drawing: ReactNode) => <G transform={`rotate(${degrees} 12 12)`}>{drawing}</G>;

// Icon name → drawing (24×24 grid). A new icon is a new line here.
const drawings = {
  tick: <Path {...ink} d={TICK} />,
  close: <Path {...ink} d={CROSS} />,
  plus: <Path {...ink} d="M10.2 3h3.6l-.5 7.7 7.7-.5v3.6l-7.7-.5.5 7.7h-3.6l.5-7.7-7.7.5v-3.6l7.7.5Z" />,
  arrowRight: arrow,
  arrowLeft: turned(180, arrow),
  chevronDown: chevron,
  chevronRight: turned(-90, chevron),
  chevronLeft: turned(90, chevron),
  receipt: (
    <>
      <Path {...pale} d={RECEIPT} />
      <Path d={RECEIPT} />
      <Path d="M8.2 9.3h7.6M8.2 12.6h7.6M8.2 15.9h4" />
    </>
  ),
  talk: (
    <>
      <Path {...pale} d="M2.5 3.5h19v13H12L7 21v-4.5H2.5Z" />
      <Path d="M2.5 3.5h19v13H12L7 21v-4.5H2.5ZM7 8.3h10M7 12h6.5" />
    </>
  ),
  document: (
    <>
      <Path {...pale} d="M4.5 2.5H14l5.5 5.5v13.5h-15Z" />
      <Path d="M4.5 2.5H14l5.5 5.5v13.5h-15ZM8 12.5h8M8 16.5h5" />
      <Path {...ink} d="M13 2h1.5l5.5 5.5V9h-7Z" />
    </>
  ),
  photo: (
    <>
      <Path {...pale} d="M2.5 4.5h19v15h-19Z" />
      <Path d="M2.5 4.5h19v15h-19Z" />
      <Path {...ink} d="M4 18.5 9.5 10.5l3.6 4.6 2.3-2.6 4.6 6ZM15 7h3v3h-3Z" />
    </>
  ),
  camera: (
    <>
      <Path {...pale} d="M2.5 7h19v13h-19Z" />
      <Path d="M2.5 7h4.7l2-3.5h5.6l2 3.5h4.7v13h-19Z" />
      <Circle cx="12" cy="13.2" r="3.5" />
      <Path {...ink} d="M17.3 9h2.5v2h-2.5Z" />
    </>
  ),
  calendar: (
    <>
      <Path {...pale} d="M3.5 5h17v15.5h-17Z" />
      <Path d="M3.5 5h17v15.5h-17Z" />
      <Path {...ink} d="M3.5 5h17v5h-17Z" />
      <Path d="M8 2v3.5M16 2v3.5" />
      <Path {...ink} d="M13.5 13.5H17V17h-3.5Z" />
    </>
  ),
  euro: <Path d="M19 5.2A8.2 8.2 0 1 0 19 18.8M2.5 10h11.5M2.5 14h10.5" strokeWidth={2.7} />,
  clock: (
    <>
      <Circle {...pale} cx="12" cy="12" r="9" />
      <Circle cx="12" cy="12" r="9" />
      <Path {...ink} d="M10.8 6h2.4l-.2 5.6 4 2.4-1.2 1.9-5.2-3.2Z" />
    </>
  ),
  user: (
    <>
      <Path {...ink} d="M12 2.5 16 5v4.5L12 12.5 8 9.5V5Z" />
      <Path {...pale} d="M3.5 21.5 5.5 15 9 13.5l3 2.5 3-2.5 3.5 1.5 2 6.5Z" />
      <Path d="M3.5 21 5.5 15 9 13.5l3 2.5 3-2.5 3.5 1.5 2 6Z" />
    </>
  ),
  logout: (
    <>
      <Path d="M13 3.5h7.5v17H13" />
      <G transform="translate(-.6 4.8) scale(.6) rotate(180 12 12)">{arrow}</G>
    </>
  ),
  // A sticky note on a document, "look here": the mark is cut out of it, the corner is folded
  alert: turned(-7, <>
    <Path {...ink} fillRule="evenodd" d="M1.7 1.7h20.6V16H16v6.3H1.7ZM8 4.8l1.3 8.7h3.2l1.3-8.7ZM9.2 15.4v3.4h3.4v-3.4Z" />
    <Path {...ink} d="M17.7 17.7h4.6l-4.6 4.6Z" />
  </>),
  bell: (
    <>
      <Path {...pale} d="M4 17.5 6.2 14.5V9.7C6.2 6.2 8.5 4 12 4s5.8 2.2 5.8 5.7v4.8l2.2 3Z" />
      <Path d="M12 4.2V1.8M4 17.5l2.2-3V9.7C6.2 6.2 8.5 4 12 4s5.8 2.2 5.8 5.7v4.8l2.2 3Z" />
      <Path {...ink} d="M8.8 19.3h6.4L12 22.7Z" />
    </>
  ),
  pen: (
    <>
      <Path d="M8.7 19.3 3.5 20.5l1.2-5.2L15.8 4.2l4 4Z" />
      <Path {...ink} d="M15.8 2.8 21.2 8.2l-3 3-5.4-5.4ZM3 21l.9-4 3.1 3.1Z" />
    </>
  ),
  globe: (
    <>
      <Circle cx="12" cy="12" r="9.3" />
      <Path d="M2.7 12h18.6M12 2.7C8.2 6.9 8.2 17.1 12 21.3 15.8 17.1 15.8 6.9 12 2.7Z" />
    </>
  ),
  sun: (
    <>
      <Circle {...ink} cx="12" cy="12" r="4.6" />
      <Path {...ink} d="M10.5 5 12 1l1.5 4ZM10.5 19l1.5 4 1.5-4ZM5 10.5 1 12l4 1.5ZM19 10.5l4 1.5-4 1.5ZM6 8.2 4.2 4.2 8.2 6ZM15.8 6l4-1.8L18 8.2ZM18 15.8l1.8 4-4-1.8ZM8.2 18l-4 1.8 1.8-4Z" />
    </>
  ),
  moon: (
    <>
      <Path {...pale} d="M13.5 3C9.5 5.5 9 13 15 16.5c2 1.1 4 1.2 5.5.7C18.5 20.2 15.5 21.5 12 21.5 6.8 21.5 2.5 17.3 2.5 12c0-5 4-9 11-9Z" />
      <Path d="M13.5 3C9.5 5.5 9 13 15 16.5c2 1.1 4 1.2 5.5.7C18.5 20.2 15.5 21.5 12 21.5 6.8 21.5 2.5 17.3 2.5 12c0-5 4-9 11-9Z" />
    </>
  ),
  eye: (
    <>
      <Path d="M1.5 12C4.5 7.5 8 5.3 12 5.3S19.5 7.5 22.5 12c-3 4.5-6.5 6.7-10.5 6.7S4.5 16.5 1.5 12Z" />
      <Path {...ink} d="M12 8.2a3.8 3.8 0 1 0 3.8 3.8H12Z" />
    </>
  ),
  eyeOff: (
    <>
      <Path d="M1.5 12C4.5 7.5 8 5.3 12 5.3S19.5 7.5 22.5 12c-3 4.5-6.5 6.7-10.5 6.7S4.5 16.5 1.5 12Z" />
      <Path {...ink} d="M3.2 2.8 5.2 1.2C9.8 7.6 15.2 14.6 21.3 21.5l-1.2 1.2C13.8 16.8 8 10 3.2 2.8Z" />
    </>
  ),
  store: (
    <>
      <Path d="M4 11v10h16V11M9.5 21v-6h5v6" />
      <Path {...ink} d="M4.5 3h3L6.6 10.5H2ZM10.5 3h3l.4 7.5h-3.8ZM16.5 3h3L22 10.5h-4.6Z" />
      <Path d="M4.5 3.9h15" />
    </>
  ),
  search: (
    <>
      <Circle {...pale} cx="10.2" cy="10.2" r="7" />
      <Circle cx="10.2" cy="10.2" r="7" />
      <Path {...ink} d="M14 16.4 16.4 14l6 5.4-3 3Z" />
    </>
  ),
  trash: (
    <>
      <Path {...pale} d="M5 7h14l-1.2 14H6.2Z" />
      <Path d="M5 7h14l-1.2 14H6.2ZM2.5 7h19M9 7V3.3h6V7" />
      <Path {...ink} d="M9 10.3h1.9l.4 7.7H9.7ZM13.1 10.3H15l-.7 7.7h-1.6Z" />
    </>
  ),
  lock: (
    <>
      <Path {...pale} d="M4.5 10.5h15V21h-15Z" />
      <Path d="M4.5 10.5h15V21h-15ZM8 10.5V7a4 4 0 0 1 8 0v3.5" />
      <Path {...ink} d="M10.3 13.5h3.4l-.8 4.5h-1.8Z" />
    </>
  ),
  offline: (
    <>
      <Path d="M1.8 9.3C7.7 3.9 16.3 3.9 22.2 9.3M5.3 13.5c3.9-3.5 9.5-3.5 13.4 0M9 17.5c1.8-1.5 4.2-1.5 6 0" />
      <Path {...ink} d="M3.2 2.8 5.2 1.2C9.8 7.6 15.2 14.6 21.3 21.5l-1.2 1.2C13.8 16.8 8 10 3.2 2.8Z" />
    </>
  ),
  again: (
    <>
      <Path d="M19.4 7.3A9 9 0 1 0 21 12.5" />
      <Path {...ink} d="M21.8 2.8 14.8 8.3l6.9 1.9Z" />
    </>
  ),
  suitcase: (
    <>
      <Path {...pale} d="M2.5 7.5h19V20h-19Z" />
      <Path d="M2.5 7.5h19V20h-19ZM8 7.5V3.5h8v4" />
      <Path {...ink} d="M5.5 7.5h2.3V20H5.5ZM16.2 7.5h2.3V20h-2.3Z" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof drawings;

interface IconProps {
  name: IconName;
  color: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function Icon({ name, color, size = 22, style }: IconProps) {
  return (
    <Drawing color={color} size={size} style={style}>
      {drawings[name]}
    </Drawing>
  );
}

/** The sheet every icon is drawn on: the colour and the thickness of the lines are the same for all. */
export function Drawing({ color, size, style, children }: Omit<IconProps, 'name' | 'size'> & { size: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" color={color} fill="none" stroke="currentColor" strokeWidth={1.9} strokeMiterlimit={10} style={style} accessible={false}>
      {children}
    </Svg>
  );
}
