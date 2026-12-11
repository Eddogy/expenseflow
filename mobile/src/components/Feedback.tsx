// Pranešimai (toast) ir patvirtinimo lapas – savi, nes Android Alert atrodo kitaip nei visa programėlė.
import { Ionicons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

type Tone = 'success' | 'danger';

interface ConfirmOptions {
  title: string;
  text?: string;
  /** Patvirtinimo mygtuko tekstas, pvz., „Ištrinti“. */
  confirmLabel: string;
  /** Griaunantis veiksmas (trynimas). */
  danger?: boolean;
}

interface Feedback {
  /** Trumpas pranešimas apačioje (dingsta pats). */
  toast: (text: string, tone?: Tone) => void;
  /** „Ar tikrai?“ – grąžina true, jei žmogus patvirtino. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<Feedback>({ toast: () => undefined, confirm: () => Promise.resolve(false) });

export function useFeedback(): Feedback {
  return useContext(FeedbackContext);
}

/** Kiek laiko rodomas pranešimas: ilgesniam tekstui – ilgiau (perskaityti reikia spėti). */
const durationFor = (text: string) => Math.min(7000, 3000 + text.length * 40);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; text: string; tone: Tone } | null>(null);
  const [question, setQuestion] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);

  const toast = useCallback((text: string, tone: Tone = 'success') => setCurrent({ id: Date.now(), text, tone }), []);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setQuestion({ ...options, resolve })), []);
  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  function answer(ok: boolean) {
    question?.resolve(ok);
    setQuestion(null);
  }

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {current && <ToastView key={current.id} text={current.text} tone={current.tone} onDone={() => setCurrent(null)} />}
      <ConfirmView options={question} onAnswer={answer} />
    </FeedbackContext.Provider>
  );
}

function ToastView({ text, tone, onDone }: { text: string; tone: Tone; onDone: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  // 0 → 1 – atsiradimas, atgal – išnykimas; useState, kad Animated.Value būtų sukurtas vieną kartą.
  const [shown] = useState(() => new Animated.Value(0));

  const hide = useCallback(() => {
    Animated.timing(shown, { toValue: 0, duration: 200, useNativeDriver: true }).start(onDone);
  }, [shown, onDone]);

  useEffect(() => {
    Animated.spring(shown, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(hide, durationFor(text));
    return () => clearTimeout(timer);
  }, [shown, hide, text]);

  return (
    <Animated.View
      // Pranešimas virš turinio, bet pro jį galima spausti tai, kas po juo (box-none).
      pointerEvents="box-none"
      style={[
        styles.toastWrap,
        { bottom: insets.bottom + 20, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] },
      ]}
    >
      <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <Ionicons
          name={tone === 'success' ? 'checkmark-circle' : 'alert-circle'}
          size={22}
          color={tone === 'success' ? colors.mint : '#f19287'}
        />
        <Text style={styles.toastText}>{text}</Text>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Uždaryti pranešimą" style={styles.toastClose}>
          <Ionicons name="close" size={18} color={colors.inkMuted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

function ConfirmView({ options, onAnswer }: { options: ConfirmOptions | null; onAnswer: (ok: boolean) => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={options !== null} transparent animationType="fade" onRequestClose={() => onAnswer(false)} statusBarTranslucent navigationBarTranslucent>
      {/* Pritemdytas fonas: paspaudus šalia – tas pats, kas „Atšaukti“. */}
      <Pressable style={styles.backdrop} onPress={() => onAnswer(false)} accessibilityLabel="Atšaukti">
        {options && (
          // Paspaudimas ant paties lapo fono neturi jo uždaryti.
          <Pressable style={[styles.sheet, { marginBottom: insets.bottom + 16 }]} onPress={() => undefined} accessible={false}>
            <Text style={styles.sheetTitle} accessibilityRole="header">
              {options.title}
            </Text>
            {options.text ? <Text style={styles.sheetText}>{options.text}</Text> : null}
            <View style={styles.sheetActions}>
              <Pressable onPress={() => onAnswer(false)} accessibilityRole="button" style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}>
                <Text style={styles.quietText}>Atšaukti</Text>
              </Pressable>
              <Pressable
                onPress={() => onAnswer(true)}
                accessibilityRole="button"
                style={({ pressed }) => [options.danger ? styles.dangerButton : styles.primaryButton, pressed && styles.pressed]}
              >
                <Text style={options.danger ? styles.dangerText : styles.primaryText}>{options.confirmLabel}</Text>
              </Pressable>
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  toastText: { flexShrink: 1, fontSize: 15, lineHeight: 21, color: '#ffffff' },
  toastClose: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },

  backdrop: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 16, backgroundColor: 'rgba(5,16,11,0.45)' },
  sheet: {
    padding: 22,
    paddingBottom: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: t.colors.popLine,
    backgroundColor: t.colors.popBg,
    gap: 6,
    elevation: 12,
  },
  sheetTitle: { fontSize: 18, fontWeight: '600', lineHeight: 24, color: '#ffffff' },
  sheetText: { fontSize: 15, lineHeight: 22, color: t.colors.inkText },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
  quiet: { minHeight: 44, paddingHorizontal: 16, borderRadius: 8, justifyContent: 'center' },
  quietText: { fontSize: 16, fontWeight: '600', color: t.colors.inkText },
  dangerButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 8, justifyContent: 'center', backgroundColor: '#e6eeea' },
  dangerText: { fontSize: 16, fontWeight: '600', color: '#8f3a31' },
  primaryButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 8, justifyContent: 'center', backgroundColor: t.colors.mint },
  primaryText: { fontSize: 16, fontWeight: '600', color: '#03140c' },
  pressed: { opacity: 0.8 },
}));
