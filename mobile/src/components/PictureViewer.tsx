import { useTranslation } from 'react-i18next';
import { Image, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { fixed } from '@/theme';

import { IconButton } from './Button';

const MOST = 5; // small print on a receipt is still readable, more would only be blurred

interface PictureViewerProps {
  uri: string | null;
  label: string;
  onClose: () => void;
}

/** A document over the whole screen: two fingers make it larger, two taps too, one finger moves it. */
export function PictureViewer({ uri, label, onClose }: PictureViewerProps) {
  return (
    <Modal visible={uri !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* A Modal is a window of its own, so gestures and insets need their own roots */}
      <GestureHandlerRootView style={styles.page}>
        <SafeAreaProvider>{uri && <Zoomable uri={uri} label={label} onClose={onClose} />}</SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Zoomable({ uri, label, onClose }: PictureViewerProps & { uri: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0 });

  /** The picture cannot be moved further than its own edge. */
  const settle = (nextScale: number, nextX: number, nextY: number, animate: boolean) => {
    'worklet';
    const s = Math.min(MOST, Math.max(1, nextScale));
    const roomX = (width * (s - 1)) / 2;
    const roomY = (height * (s - 1)) / 2;
    const px = Math.min(roomX, Math.max(-roomX, nextX));
    const py = Math.min(roomY, Math.max(-roomY, nextY));
    scale.set(animate ? withTiming(s) : s);
    x.set(animate ? withTiming(px) : px);
    y.set(animate ? withTiming(py) : py);
  };
  const remember = () => {
    'worklet';
    start.set({ scale: scale.get(), x: x.get(), y: y.get() });
  };

  const pinch = Gesture.Pinch()
    .onStart(remember)
    .onUpdate((e) => settle(start.get().scale * e.scale, start.get().x * e.scale, start.get().y * e.scale, false));
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(remember)
    .onUpdate((e) => settle(scale.get(), start.get().x + e.translationX, start.get().y + e.translationY, false));
  const twoTaps = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.get() > 1.05) settle(1, 0, 0, true);
      else settle(2.5, (width / 2 - e.x) * 1.5, (height / 2 - e.y) * 1.5, true);
    });

  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  return (
    <>
      <GestureDetector gesture={Gesture.Race(twoTaps, Gesture.Simultaneous(pinch, pan))}>
        <View style={styles.page} collapsable={false}>
          <Animated.View style={[styles.page, place]}>
            <Image source={{ uri }} style={styles.picture} resizeMode="contain" accessibilityLabel={label} />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={[styles.close, { top: insets.top + 8, right: insets.right + 12 }]}>
        <IconButton icon="close" size={20} label={t('Close')} color={fixed.white} onPress={onClose} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: fixed.bar },
  picture: { flex: 1 },
  close: { position: 'absolute', borderRadius: 22, backgroundColor: 'rgba(4,10,7,0.72)' },
});
