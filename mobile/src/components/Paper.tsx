// Things made of paper: tickets of a list, a till receipt torn at the bottom, and a stamp.
// A screen shows one receipt at most, otherwise it would look like a checkout.
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type AccessibilityProps, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { fixed, fontFiles, makeStyles, useTheme } from '@/theme';

const NOTCH = 6;

interface TicketProps extends AccessibilityProps {
  first: boolean;
  last: boolean;
  onPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** One of a strip of tickets: between two of them there is a dashed line with a notch at each end, so one can be torn off. */
export function Ticket({ first, last, onPress, children, style, ...a11y }: TicketProps) {
  const styles = useStyles();
  return (
    <Pressable
      {...a11y}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.ticket, first && styles.first, last && styles.last, pressed && styles.pressed, style]}
    >
      {children}
      {/* The last child, so that the notches lie on this ticket and on the one above */}
      {!first && <Perforation />}
    </Pressable>
  );
}

/** The dashed line between two tickets; the notches have the colour of the page behind. */
function Perforation() {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.perforation} pointerEvents="none">
      <View style={[styles.notch, { left: -NOTCH }]} />
      <Dash color={colors.borderStrong} />
      <View style={[styles.notch, { right: -NOTCH }]} />
    </View>
  );
}

/** A dashed line. Android draws dashed borders only around a whole box, so it is a drawing. */
export function Dash({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Svg width="100%" height={1} style={style}>
      <Line x1="0" y1="0.5" x2="100%" y2="0.5" stroke={color} strokeWidth={1} strokeDasharray="5 5" />
    </Svg>
  );
}

const TOOTH = 7;

/** The teeth of a torn sheet: as many as fit into the width. */
function teeth(width: number): string {
  const count = Math.max(1, Math.round(width / (2 * TOOTH)));
  const step = width / count;
  return `M0 0H${width}${Array.from({ length: count }, (_, i) => `L${(width - (i + 0.5) * step).toFixed(1)} ${TOOTH}L${(width - (i + 1) * step).toFixed(1)} 0`).join('')}Z`;
}

/** A till receipt: white paper with a monospaced font, torn at the bottom. */
export function Slip({ children, style, paper }: { children: ReactNode; style?: StyleProp<ViewStyle>; paper?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  return (
    <View style={style} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.slip, paper]}>{children}</View>
      <Svg width={width} height={TOOTH} style={styles.teeth}>
        {width > 0 && <Path d={teeth(width)} fill={colors.slip} />}
      </Svg>
    </View>
  );
}

/** A line printed on a receipt: words on the left, a number on the right. */
interface SlipLineProps {
  left: string;
  right: string;
  total?: boolean;
  /** How much it may grow with the text of the phone. A slip that is only a picture has one width, so it keeps its size. */
  grow?: number;
}

export function SlipLine({ left, right, total = false, grow }: SlipLineProps) {
  const styles = useStyles();
  return (
    <View style={styles.slipLine}>
      <Text style={[styles.slipText, styles.slipLeft, total && styles.slipTotal]} maxFontSizeMultiplier={grow}>{left}</Text>
      <Text style={[styles.slipText, total && styles.slipTotal]} maxFontSizeMultiplier={grow}>{right}</Text>
    </View>
  );
}

export function SlipDash() {
  const styles = useStyles();
  return <Dash color={fixed.slipLine} style={styles.slipDash} />;
}

/** A tilted stamp in ink: what has to be done, or that everything is done. */
export function Stamp({ text, color, small = false, style }: { text: string; color: string; small?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.stamp, { borderColor: color }, style]}>
      <Text style={[styles.stampText, small && styles.stampSmall, { color }]} numberOfLines={1} maxFontSizeMultiplier={small ? 1 : 1.3}>
        {text.toUpperCase()}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  ticket: { backgroundColor: t.colors.surface, paddingHorizontal: 16, paddingVertical: 14, marginHorizontal: 16 },
  first: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  last: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  pressed: { backgroundColor: t.colors.pressed },
  perforation: { position: 'absolute', top: -NOTCH, left: 0, right: 0, height: 2 * NOTCH, justifyContent: 'center' },
  notch: { position: 'absolute', top: 0, width: 2 * NOTCH, height: 2 * NOTCH, borderRadius: NOTCH, backgroundColor: t.colors.bg },

  slip: { backgroundColor: t.colors.slip, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 12 },
  teeth: { marginTop: -0.5 },
  slipLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  slipLeft: { flexShrink: 1 },
  slipText: { fontFamily: fontFiles.mono, fontSize: 13, lineHeight: 20, color: fixed.slipInk },
  slipTotal: { fontFamily: fontFiles.monoBold, fontSize: 18, lineHeight: 26 },
  slipDash: { marginVertical: 8 },

  stamp: { alignSelf: 'flex-start', borderWidth: 2, borderRadius: 4, paddingHorizontal: 7, paddingTop: 1, transform: [{ rotate: '-6deg' }] },
  stampText: { fontFamily: fontFiles.monoBold, fontSize: 15, lineHeight: 21 },
  stampSmall: { fontSize: 12, lineHeight: 17 },
}));
