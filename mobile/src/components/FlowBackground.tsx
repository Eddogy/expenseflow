import { useIsFocused } from 'expo-router';
import { useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { fixed, makeStyles } from '@/theme';

// The money that flows behind the black top, as on the website: thin waves with glowing signs of different currencies on them.
// The drawing has a fixed width and holds on to the right edge; the words of the screen are on the left.

const WIDTH = 720;
const HEIGHT = 250; // the usual height
const EDGE = 30; // the signs start and finish outside the drawing
const WAVES = 4;
const FROM = 0.68; // the money begins to show only to the right of the words

/** The height of a wave at x, from 0 on the left to 1 on the right. */
function waveY(wave: number, x: number, height: number): number {
  'worklet';
  const base = height * (0.3 + 0.19 * wave);
  return base + 20 * Math.sin(x * 7.4 + wave * 0.55 + 0.4) + 8 * Math.sin(x * 14.7 + wave * 1.3) - 34 * x * x;
}

const steps = Array.from({ length: 81 }, (_, i) => i / 80);
const wavePath = (wave: number, height: number) => `M${steps.map((x) => `${(x * (WIDTH + 2 * EDGE) - EDGE).toFixed(1)} ${waveY(wave, x, height).toFixed(1)}`).join('L')}`;

// Only signs that everybody takes for money at a glance. Different speeds and sizes, so the movement does not look mechanical
const signs = ['€', '$', '€', '£', '€', '¥', '$', '€'].map((sign, i) => ({
  sign,
  far: i % 3 === 1,
  size: [24, 16, 20][i % 3] ?? 20,
  wave: (i * 3) % WAVES,
  seconds: 30 + ((i * 7) % 19),
  start: 0.5 + 0.5 * ((0.21 + i * 0.618) % 1), // the golden ratio spreads them evenly
}));

const DAY = 86_400; // seconds; longer than anybody keeps the screen open

interface FlowProps {
  /** Hardly visible, behind a message. */
  quiet?: boolean;
  height?: number;
  /** How much lower than the bottom of the black part it begins. */
  down?: number;
}

/** One clock moves all the signs, and only on the graphics thread, so the screen itself does nothing. */
export function FlowBackground({ quiet = false, height = HEIGHT, down = 0 }: FlowProps) {
  const styles = useStyles();
  const focused = useIsFocused();
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const waves = useMemo(() => Array.from({ length: WAVES }, (_, wave) => wavePath(wave, height)), [height]);
  const light = `flow-${useId().replace(/\W/g, '')}`;

  // A covered screen stops: money that nobody sees would only use the battery
  useEffect(() => {
    if (!focused || still) return;
    const now = clock.get();
    clock.set(withTiming(now + DAY, { duration: DAY * 1000, easing: Easing.linear }));
    return () => cancelAnimation(clock);
  }, [focused, still, clock]);

  return (
    // Decoration only, so it is hidden from screen readers
    <View style={[styles.clip, quiet && styles.quiet]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.drawing, { height, bottom: -down }]}>
        <Svg width={WIDTH} height={height}>
          <Defs>
            <LinearGradient id={light} x1="0" x2={WIDTH} y1="0" y2="0" gradientUnits="userSpaceOnUse">
              <Stop offset={FROM - 0.08} stopColor={fixed.mint} stopOpacity="0" />
              <Stop offset="0.86" stopColor={fixed.mint} stopOpacity="0.42" />
              <Stop offset="1" stopColor={fixed.mint} stopOpacity="0.3" />
            </LinearGradient>
          </Defs>
          {waves.map((d) => (
            <Path key={d} d={d} fill="none" stroke={`url(#${light})`} strokeWidth={1.3} />
          ))}
        </Svg>
        {signs.map((sign, i) => (
          <Sign key={i} clock={clock} height={height} {...sign} />
        ))}
      </View>
    </View>
  );
}

type SignProps = (typeof signs)[number] & { clock: SharedValue<number>; height: number };

/** One sign rides on its wave, appears after the words and fades at the right edge. */
function Sign({ clock, height, sign, far, size, wave, seconds, start }: SignProps) {
  const styles = useStyles();
  const place = useAnimatedStyle(() => {
    const x = (start + clock.get() / seconds) % 1;
    return {
      opacity: Math.max(0, Math.min(1, (x - FROM) / 0.14, (1 - x) / 0.05)),
      transform: [{ translateX: x * (WIDTH + 2 * EDGE) - EDGE - size / 2 }, { translateY: waveY(wave, x, height) - size * 0.75 }],
    };
  });
  return (
    <Animated.Text style={[styles.sign, far && styles.far, { fontSize: size, width: size * 1.6 }, place]} allowFontScaling={false}>
      {sign}
    </Animated.Text>
  );
}

const useStyles = makeStyles(() => ({
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  quiet: { opacity: 0.6 },
  drawing: { position: 'absolute', right: 0, bottom: 0, width: WIDTH },
  sign: { position: 'absolute', left: 0, top: 0, fontSize: 20, fontWeight: '500', color: fixed.mint, textShadowColor: 'rgba(61,220,151,0.9)', textShadowRadius: 12 },
  far: { color: 'rgba(61,220,151,0.62)' },
}));
