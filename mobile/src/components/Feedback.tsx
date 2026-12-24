// Short messages at the bottom and the question "Are you sure?": our own, because the ones of Android look like another app.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fixed, makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

type Tone = 'success' | 'danger';

interface ConfirmOptions {
  title: string;
  text?: string;
  /** The words on the button, e.g. "Delete". */
  confirmLabel: string;
  danger?: boolean;
}

interface Feedback {
  /** A short message at the bottom (disappears by itself). */
  toast: (text: string, tone?: Tone) => void;
  /** "Are you sure?" – returns true if the person confirmed. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<Feedback>({ toast: () => undefined, confirm: () => Promise.resolve(false) });

export function useFeedback(): Feedback {
  return useContext(FeedbackContext);
}

/** A longer text stays longer, so that there is time to read it. */
const durationFor = (text: string) => Math.min(8000, 3000 + text.length * 45);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const [current, setCurrent] = useState<{ id: number; text: string; tone: Tone } | null>(null);
  const [question, setQuestion] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  // The question stays on the sheet while the sheet goes away, otherwise it would be empty for a moment
  const [asked, setAsked] = useState<ConfirmOptions | null>(null);

  const toast = useCallback((text: string, tone: Tone = 'success') => setCurrent({ id: Date.now(), text, tone }), []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setAsked(options);
        setQuestion({ ...options, resolve });
      }),
    [],
  );
  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);
  const hide = useCallback(() => setCurrent(null), []);

  function answer(ok: boolean) {
    question?.resolve(ok);
    setQuestion(null);
  }

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {current && <Toast key={current.id} text={current.text} tone={current.tone} onDone={hide} />}
      <Sheet open={question !== null} onClose={() => answer(false)} title={asked?.title ?? ''}>
        {asked?.text ? <Text style={[styles.question, { color: colors.text }]}>{asked.text}</Text> : null}
        <View style={styles.actions}>
          <Button title={asked?.confirmLabel ?? ''} variant={asked?.danger ? 'danger' : 'main'} onPress={() => answer(true)} />
          <Button title={t('Cancel')} variant="quiet" onPress={() => answer(false)} />
        </View>
      </Sheet>
    </FeedbackContext.Provider>
  );
}

function Toast({ text, tone, onDone }: { text: string; tone: Tone; onDone: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setTimeout(onDone, durationFor(text));
    return () => clearTimeout(timer);
  }, [onDone, text]);

  return (
    // Whatever is around the message can still be tapped (box-none)
    <Animated.View pointerEvents="box-none" entering={FadeInDown.duration(220)} exiting={FadeOut.duration(160)} style={[styles.toastWrap, { bottom: insets.bottom + 92 }]}>
      <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <Icon name={tone === 'success' ? 'tick' : 'alert'} size={22} color={tone === 'success' ? fixed.mint : fixed.nightDanger} />
        <Text style={styles.toastText}>{text}</Text>
        <Pressable onPress={onDone} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close message')} style={styles.toastClose}>
          <Icon name="close" size={16} color={fixed.nightMuted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  question: { fontSize: 16, lineHeight: 23 },
  actions: { gap: 6, marginTop: 6 },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    maxWidth: 560,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.colors.popLine,
    backgroundColor: t.colors.popBg,
    elevation: 8,
  },
  toastText: { flexShrink: 1, fontSize: 15, lineHeight: 21, color: fixed.white },
  toastClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
}));
