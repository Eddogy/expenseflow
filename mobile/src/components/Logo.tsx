import { useEffect, useId, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { fixed, makeStyles } from '@/theme';

// The logo, the same as on the website: a receipt thrown on a green tile, a little tilted, with the letter E and the line of
// the total under it. On the home screen the lowest bar of the E sometimes shrinks (E → F) and "Flow" lights up.

const REST_MS = 14_000;
const LIT_MS = 1_500;
const FOOT = 14.5; // the length of the lowest bar of the E

const paper = 'M16 11a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v40.5l-4 5-4-5-4 5-4-5-4 5-4-5-4 5-4-5Z'; // torn at the bottom
const letterF = 'M22.5 14.5h19v5h-14v3.5h11v5h-11v8.5h-5Z'; // E = F + the lowest bar

const MovingRect = Animated.createAnimatedComponent(Rect);

interface LogoProps {
  size?: number;
  withText?: boolean;
  /** On the home screen: from time to time E turns into F and "Flow" lights up. */
  live?: boolean;
}

export function Logo({ size = 32, withText = true, live = false }: LogoProps) {
  const styles = useStyles();
  const still = useReducedMotion();
  const [lit, setLit] = useState(false);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!live || still) return;
    let off: ReturnType<typeof setTimeout> | undefined;
    const on = setInterval(() => {
      setLit(true);
      off = setTimeout(() => setLit(false), LIT_MS);
    }, REST_MS);
    return () => {
      clearInterval(on);
      clearTimeout(off);
      setLit(false);
    };
  }, [live, still]);

  useEffect(() => {
    glow.set(withTiming(lit ? 1 : 0, { duration: 420 }));
  }, [lit, glow]);

  const foot = useAnimatedProps(() => ({ width: FOOT * (1 - glow.get()) }));
  const light = useAnimatedStyle(() => ({ opacity: glow.get() }));

  // Unique: a screen can have several logos, and an SVG id must not repeat
  const fill = `logo-${useId().replace(/\W/g, '')}`;
  const fontSize = size * 0.62;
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
        <Rect width="64" height="64" rx="15" fill={`url(#${fill})`} />
        <G transform="rotate(-8 32 32)">
          <Path d={paper} transform="translate(3.5 3)" fill="#064a31" fillOpacity={0.42} />
          <Path d={paper} fill="#ffffff" />
          <G fill="#0b7f56">
            <Path d={letterF} />
            <MovingRect animatedProps={foot} x="27" y="31.5" width={FOOT} height="5" />
            <Rect x="22.5" y="41" width="10" height="4" rx="1.4" fillOpacity={0.45} />
            <Rect x="35.5" y="41" width="6" height="4" rx="1.4" />
          </G>
        </G>
      </Svg>
      {withText && (
        // The name is part of the picture, so it does not grow with the text of the phone
        <Text style={[styles.text, { fontSize }]} allowFontScaling={false}>
          Expense
          <Text style={styles.flow}>Flow</Text>
        </Text>
      )}
      {withText && live && (
        // The same word again, only with the light around it: a shadow cannot be animated, its opacity can
        <Animated.Text style={[styles.text, styles.light, { fontSize, left: size + 10 }, light]} allowFontScaling={false}>
          <Text style={styles.hidden}>Expense</Text>Flow
        </Animated.Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: fixed.white },
  flow: { fontWeight: '700', color: fixed.mint },
  light: { position: 'absolute', color: '#d8ffee', textShadowColor: fixed.mint, textShadowRadius: 14 },
  hidden: { fontWeight: '700', color: 'transparent', textShadowColor: 'transparent' },
}));
