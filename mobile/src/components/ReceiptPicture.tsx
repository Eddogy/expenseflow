import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { PhotoSource } from '@/lib/photo';
import { fixed, makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { PictureViewer } from './PictureViewer';

const HEIGHT = 250;

interface ReceiptPictureProps {
  uri: string | null;
  /** The phone is reading the receipt right now. */
  reading: boolean;
  /** What was filled in, or why nothing was. */
  message: string | null;
  onTake: (source: PhotoSource) => void;
  onRemove: () => void;
}

/** The photo of a new expense. While the phone reads it, a line of light goes over the paper. */
export function ReceiptPicture({ uri, reading, message, onTake, onRemove }: ReceiptPictureProps) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);

  if (!uri) {
    return (
      <View style={styles.none}>
        <Button title={t('Photograph a receipt')} icon="camera" variant="second" onPress={() => onTake('camera')} />
        <Button title={t('Choose from the gallery')} variant="quiet" onPress={() => onTake('library')} />
        <Text style={[type.meta, styles.noneText]}>{t('The phone reads the receipt and fills in the form. Without a document your manager cannot approve the expense.')}</Text>
      </View>
    );
  }
  return (
    <View style={styles.group}>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('Photo of the receipt')} style={styles.tray}>
        <Image source={{ uri }} style={styles.picture} resizeMode="contain" />
        {reading && <ReadingLight />}
      </Pressable>
      <View style={styles.under}>
        <Text style={[type.body, styles.message]} accessibilityLiveRegion="polite">
          {reading ? t('Reading the receipt…') : (message ?? t('The photo will be added to the expense.'))}
        </Text>
        <View style={styles.actions}>
          <Button title={t('Again')} icon="camera" variant="second" small disabled={reading} onPress={() => onTake('camera')} />
          <Button title={t('Remove')} icon="trash" variant="second" small disabled={reading} onPress={onRemove} />
        </View>
      </View>
      <PictureViewer uri={open ? uri : null} label={t('Photo of the receipt')} onClose={() => setOpen(false)} />
    </View>
  );
}

function ReadingLight() {
  const styles = useStyles();
  const still = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (!still) y.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(y);
  }, [still, y]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() * (HEIGHT - 3) }] }));
  return still ? null : <Animated.View style={[styles.light, place]} />;
}

const useStyles = makeStyles((t) => ({
  none: { gap: 4 },
  noneText: { textAlign: 'center', paddingHorizontal: 12 },
  group: { gap: 14 },
  tray: { height: HEIGHT, borderRadius: 12, overflow: 'hidden', backgroundColor: t.colors.tray },
  picture: { width: '100%', height: '100%' },
  light: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: fixed.mint, boxShadow: '0 0 18px 7px rgba(61,220,151,0.55)' },
  under: { gap: 12 },
  message: { color: t.colors.textStrong },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
}));
