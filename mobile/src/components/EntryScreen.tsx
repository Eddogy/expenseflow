import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chooseLanguage, currentLanguage, languages } from '@/i18n';
import { useKeyboardOpen } from '@/lib/useKeyboardOpen';
import { fixed, makeStyles, useTheme } from '@/theme';

import { ShortChoice } from './Choice';
import { Logo } from './Logo';
import { ClockCover, Night } from './Night';

interface EntryScreenProps {
  headline: string;
  /** Drawn between the words and the paper; it is told the height left there, and draws nothing if it would not fit whole. */
  picture: (room: number) => ReactNode;
  children: ReactNode;
}

/** The screens before a person is let in: a few words on black, and a form on white paper under them. */
export function EntryScreen({ headline, picture, children }: EntryScreenProps) {
  const { t } = useTranslation();
  const { common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [room, setRoom] = useState(0);
  const typing = useKeyboardOpen(); // while typing, the button has to stay in sight
  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" bounces={false}>
        <Night flow="full" flowDown={Math.max(0, WAVES - room)} style={styles.top}>
          <View style={styles.bar}>
            <Logo size={38} />
            <ShortChoice
              label={t('Language')}
              options={languages.map((l) => ({ value: l.value, label: l.short }))}
              value={currentLanguage()}
              onChange={chooseLanguage}
            />
          </View>
          <Text style={styles.headline} maxFontSizeMultiplier={1.3} textBreakStrategy="balanced">
            {headline}
          </Text>
          <View
            style={[styles.picture, typing && styles.pictureTyping]}
            onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
          >
            {!typing && picture(room)}
          </View>
        </Night>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>{children}</View>
      </ScrollView>
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

const WAVES = 218; // with less room than this under the words, the money flows lower and never crosses them
const OVERLAP = 22; // the paper lies on the black part, so its round corners have black behind them

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1 },
  top: { flexGrow: 1, paddingBottom: OVERLAP },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginRight: -8 },
  headline: { fontSize: 33, fontWeight: '700', letterSpacing: -0.9, lineHeight: 39, color: fixed.white, marginTop: 26, maxWidth: 330 },
  picture: { flexGrow: 1, minHeight: 30 },
  pictureTyping: { minHeight: 16 },
  sheet: { marginTop: -OVERLAP, paddingHorizontal: 20, paddingTop: 26, gap: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: t.colors.surface },
}));
