// The logo: a receipt with a cut-out letter E and a barcode on a gradient tile (SVG).
import { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { makeStyles } from '@/theme';

// Paths on a 64×64 grid. The outline of the receipt with torn edges at the top and bottom.
const receiptOutline =
  'M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11' +
  'V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z';
// The letter E is a hole in the receipt (the tile shows through): one post and three bars.
const letterE = 'M21 15H42V21H27V24H37V30H27V33H42V39H21Z';
// The barcode: seven bars of different widths (holes too).
const barcode =
  'M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z';

interface LogoProps {
  /** The size of the mark in points. */
  size?: number;
  /** Show the name next to it (yes by default). */
  withText?: boolean;
  /** The font size of the name. */
  textSize?: number;
  /** On a light background (sign-in): dark "Expense" and green "Flow". */
  onLight?: boolean;
}

export function Logo({ size = 32, withText = true, textSize = 20, onLight = false }: LogoProps) {
  const styles = useStyles();
  // A unique gradient name: there can be several logos on a screen, and an SVG id must not repeat.
  const fill = `logo-${useId().replace(/:/g, '')}`;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="ExpenseFlow">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={fill} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#3ddc97" />
            <Stop offset="0.5" stopColor="#1aae72" />
            <Stop offset="1" stopColor="#0b7f56" />
          </LinearGradient>
        </Defs>
        <Rect width="64" height="64" rx="16" fill={`url(#${fill})`} />
        {/* evenodd: the E and the barcode are real holes, and the tile shows through them. */}
        <Path fill="#ffffff" fillRule="evenodd" d={`${receiptOutline} ${letterE} ${barcode}`} />
      </Svg>
      {withText && (
        <Text style={[styles.text, onLight && styles.textOnLight, { fontSize: textSize }]}>
          Expense<Text style={[styles.accent, onLight && styles.accentOnLight]}>Flow</Text>
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // By default the logo is on the dark header, so its text is light in both themes.
  text: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: '#ffffff' },
  // The size comes from the name (textSize), so it is not set here.
  accent: { fontWeight: '700', color: t.colors.mint },
  textOnLight: { color: t.colors.textStrong },
  // Mint is too pale on a light background, so a darker green is used (contrast ≥ 4.5:1).
  accentOnLight: { color: t.colors.primaryText },
}));
