import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardOpen } from '@/lib/useKeyboardOpen';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { FieldPlacesContext, firstMarked, placeOf, type FieldPlaces, type ViewRef } from './fieldPlaces';
import { ClockCover } from './Night';
import { Notice } from './Notice';
import { useAskBeforeLeaving } from './useAskBeforeLeaving';

interface FormFrameProps {
  /** The black top. It scrolls away, so the keyboard leaves room for the fields. */
  top: ReactNode;
  children: ReactNode;
  /** An error that belongs to no single field. */
  error: string | null;
  /** Some fields are marked; the first of them may be off the screen. */
  marked: boolean;
  /** How many times the form was submitted: after each failed one it shows the first marked field. */
  attempts: number;
  /** Something is filled in, so leaving needs a question. */
  changed: boolean;
  submitTitle: string;
  busy: boolean;
  onSubmit: () => void;
}

/** The frame of a long form. The main button stays at the bottom, and what went wrong is said right above it. */
export function FormFrame({ top, children, error, marked, attempts, changed, submitTitle, busy, onSubmit }: FormFrameProps) {
  const { t } = useTranslation();
  const { common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  useAskBeforeLeaving(changed && !busy); // a form that has just been sent leaves by itself
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ViewRef>(null);
  const seen = useRef({ from: 0, height: 0 }); // the part of the form that is on the screen
  const [places] = useState<FieldPlaces>(() => ({ marked: new Set(), active: new Set() }));

  useEffect(() => {
    if (attempts === 0 || !content.current) return;
    void firstMarked(places.marked, content.current).then((y) => {
      if (y === null) return;
      const place = y - insets.top - 24;
      scroll.current?.scrollTo({ y: place < 120 ? 0 : place }); // near the top the title should not be cut in half
    });
    // Only a new attempt moves the form, not every change of a field
  }, [attempts, places, insets.top]);

  // The phone itself brings only the cursor into sight; the form shows the whole field with its hint
  useEffect(() => {
    if (!typing) return;
    const afterKeyboard = setTimeout(async () => {
      const [field] = places.active;
      const place = field && content.current && (await placeOf(field, content.current));
      const hidden = place ? place.bottom + 14 - (seen.current.from + seen.current.height) : 0;
      if (hidden > 0) scroll.current?.scrollTo({ y: seen.current.from + hidden });
    }, 150);
    return () => clearTimeout(afterKeyboard);
  }, [typing, places]);

  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
        onScroll={(e) => void (seen.current.from = e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
        onLayout={(e) => void (seen.current.height = e.nativeEvent.layout.height)} // the keyboard makes it smaller
      >
        <FieldPlacesContext value={places}>
          <View ref={content} collapsable={false}>
            {top}
            <View style={styles.content}>{children}</View>
          </View>
        </FieldPlacesContext>
      </ScrollView>
      {/* While typing the bar is as low as it can be: the field needs the room */}
      <View style={[styles.bar, { paddingBottom: 12 + (typing ? 0 : insets.bottom) }]}>
        {typing ? null : error ? (
          <Notice text={error} />
        ) : (
          marked && (
            <Text style={common.error} accessibilityLiveRegion="polite">
              {t('Check the marked fields.')}
            </Text>
          )
        )}
        <Button title={submitTitle} onPress={onSubmit} busy={busy} />
      </View>
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1, paddingBottom: 8 },
  content: { padding: 16, gap: 18 },
  bar: { gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: t.colors.surface, borderTopWidth: 1, borderTopColor: t.colors.border },
}));
