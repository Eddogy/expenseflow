import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chooseLanguage, currentLanguage, languages } from '@/i18n';
import { useKeyboardOpen } from '@/lib/useKeyboardOpen';
import { fixed, makeStyles, useTheme } from '@/theme';

import { ShortChoice } from './Choice';
import { Logo } from './Logo';
import { ClockCover, Night } from './Night';

interface EntryScreenProps {
  headline: string;
  /** Looks out from under the paper. Where there is no room for it, there is no picture. */
  picture: ReactNode;
  children: ReactNode;
}

/** The screens before a person is let in: a few words on black, and a form on white paper under them. */
export function EntryScreen({ headline, picture, children }: EntryScreenProps) {
  const { t } = useTranslation();
  const { common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const typing = useKeyboardOpen(); // while typing, the button has to stay in sight
  const roomy = height / fontScale > 720 && !typing;
  return (
    // "padding" on Android too: since Android 15 the window no longer shrinks for the keyboard, and it would cover the fields
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" bounces={false}>
        <Night flow="full" flowDown={roomy ? 58 : 0} style={[styles.top, roomy && styles.topRoomy, typing && styles.topTyping]}>
          <View style={styles.bar}>
            <Logo size={38} />
            <ShortChoice
              label={t('Language')}
              options={languages.map((l) => ({ value: l.value, label: l.short }))}
              value={currentLanguage()}
              onChange={chooseLanguage}
            />
          </View>
          <Text style={styles.headline} maxFontSizeMultiplier={1.3}>
            {headline}
          </Text>
          {roomy && (
            <View style={styles.picture} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
              {picture}
            </View>
          )}
        </Night>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>{children}</View>
      </ScrollView>
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1 },
  top: { paddingBottom: 52 },
  topRoomy: { paddingBottom: 158 },
  topTyping: { paddingBottom: 38 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginRight: -8 },
  headline: { fontSize: 33, fontWeight: '700', letterSpacing: -0.9, lineHeight: 39, color: fixed.white, marginTop: 26, maxWidth: 330 },
  picture: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 136 },
  sheet: { flexGrow: 1, marginTop: -22, paddingHorizontal: 20, paddingTop: 26, gap: 16, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: t.colors.surface },
}));
