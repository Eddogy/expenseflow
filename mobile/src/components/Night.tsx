// The black part at the top of a screen: it begins under the status bar, and green light comes from behind its lower right corner.
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fixed, makeStyles } from '@/theme';

import { FlowBackground } from './FlowBackground';

interface NightProps {
  children: ReactNode;
  /** How strong the money flows: not at all where people work. */
  flow?: 'none' | 'quiet' | 'full';
  /** The money flows lower by this much, when long words stand in its way. */
  flowDown?: number;
  style?: StyleProp<ViewStyle>;
}

// Every screen begins with Night, so once it is in place the picture of the start may leave. Later calls change nothing
const endStart = () => requestAnimationFrame(() => SplashScreen.hide());

export function Night({ children, flow = 'none', flowDown = 0, style }: NightProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View onLayout={endStart} style={[styles.night, { paddingTop: insets.top + 8, paddingLeft: 20 + insets.left, paddingRight: 20 + insets.right }, style]}>
      {/* On black the clock and the battery have to be light in both themes */}
      <StatusBar style="light" />
      <NightSky />
      {flow !== 'none' && <FlowBackground quiet={flow === 'quiet'} down={flowDown} />}
      {children}
    </View>
  );
}

/** Only the colours, without a layout. */
export function NightSky() {
  const styles = useStyles();
  return <View style={[StyleSheet.absoluteFill, styles.sky]} pointerEvents="none" />;
}

/** Stays under the clock of the phone while the screen scrolls, so words never run into each other. */
export function ClockCover() {
  const styles = useStyles();
  const { top } = useSafeAreaInsets();
  return <View style={[styles.clock, { height: top }]} pointerEvents="none" />;
}

const useStyles = makeStyles((t) => ({
  sky: {
    backgroundImage:
      'radial-gradient(ellipse 80% 65% at 86% 80%, rgba(61, 220, 151, 0.13), rgba(61, 220, 151, 0)), ' +
      `linear-gradient(180deg, ${fixed.nightTop} 0%, ${t.colors.night} 62%, ${fixed.nightEnd} 100%)`,
  },
  clock: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: fixed.nightTop },
  night: { backgroundColor: fixed.nightEnd, paddingBottom: 22, overflow: 'hidden' },
}));
