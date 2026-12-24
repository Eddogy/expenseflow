import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/errors';
import { useServerAddress } from '@/api/serverAddress';
import { sampleReceipt } from '@/demo/sampleReceipt';
import { isDemonstration } from '@/demo/server';
import { useReceiptPhoto } from '@/lib/useReceiptPhoto';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';

/** At the bottom, under the thumb: the camera at once, and next to it the other ways to add an expense. */
export function NewExpenseBar() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const takePhoto = useReceiptPhoto();
  const isTrying = isDemonstration(useServerAddress());
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);

  async function withPhoto(source: 'camera' | 'library') {
    const photo = await takePhoto(source);
    if (photo) router.push({ pathname: '/new-expense', params: { photo } });
  }

  /** Whoever only tries the app may have no receipt at hand. The phone reads ours the same way as a photo of their own. */
  async function withSample() {
    try {
      router.push({ pathname: '/new-expense', params: { photo: await sampleReceipt() } });
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  }

  /** The sheet has to be gone before the next window opens, otherwise Android shows them one over the other. */
  function choose(action: () => void) {
    setOpen(false);
    setTimeout(action, 180);
  }

  const ways: readonly { icon: IconName; title: string; text: string; go: () => void }[] = [
    ...(isTrying ? [{ icon: 'receipt' as const, title: t('A sample receipt'), text: t('No receipt at hand? The phone will read this one'), go: () => void withSample() }] : []),
    { icon: 'photo', title: t('From the gallery'), text: t('A photo that you already have'), go: () => void withPhoto('library') },
    { icon: 'pen', title: t('Without a photo'), text: t('Fill in the form, add the document later'), go: () => router.push('/new-expense') },
    { icon: 'suitcase', title: t('Per diem for a trip'), text: t('Say where and when, the amount is worked out'), go: () => router.push('/trip') },
  ];

  return (
    <>
      {/* The list fades under the buttons */}
      <View style={[styles.bar, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <View style={styles.main}>
          <Button title={t('Photograph a receipt')} icon="camera" onPress={() => void withPhoto('camera')} />
        </View>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('Other ways to add an expense')}
          style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
        >
          <Icon name="plus" size={22} color={colors.textStrong} />
        </Pressable>
      </View>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('New expense')}>
        <View>
          {ways.map((way) => (
            <Pressable key={way.title} onPress={() => choose(way.go)} accessibilityRole="button" style={({ pressed }) => [styles.way, pressed && styles.pressed]}>
              <Icon name={way.icon} size={28} color={colors.accent} />
              <View style={styles.wayWords}>
                <Text style={styles.wayTitle}>{way.title}</Text>
                <Text style={styles.wayText}>{way.text}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 34,
    backgroundImage: `linear-gradient(180deg, ${t.colors.bg}00 0%, ${t.colors.bg}f0 45%, ${t.colors.bg} 100%)`,
  },
  main: { flex: 1 },
  plus: {
    width: 54,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.colors.borderStrong,
    backgroundColor: t.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: t.colors.pressed },
  way: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 13, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  wayWords: { flex: 1, gap: 1 },
  wayTitle: { fontSize: 17, fontWeight: '600', color: t.colors.textStrong },
  wayText: { fontSize: 15, lineHeight: 21, color: t.colors.muted },
}));
