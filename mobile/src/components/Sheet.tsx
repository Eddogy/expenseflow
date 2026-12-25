import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles } from '@/theme';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** A sheet of paper that rises from the bottom, near the thumb. A tap outside or "Back" puts it away. */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* A Modal is a window of its own, so it needs its own provider to get the right insets */}
      <SafeAreaProvider>
        <SheetBody onClose={onClose} title={title}>
          {children}
        </SheetBody>
      </SafeAreaProvider>
    </Modal>
  );
}

function SheetBody({ onClose, title, children }: Omit<SheetProps, 'open'>) {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    // The keyboard must not cover the field that is written in
    <KeyboardAvoidingView style={styles.page} behavior="padding">
      <Pressable style={styles.shade} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
      <Animated.View entering={SlideInDown.duration(240)} style={[styles.sheet, { maxHeight: height - insets.top - 24 }]}>
        <View style={styles.grip} />
        {/* With large text the sheet can be taller than the phone, so it scrolls */}
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled" bounces={false}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1, justifyContent: 'flex-end' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,12,8,0.6)' },
  sheet: { flexShrink: 1, width: '100%', maxWidth: 560, alignSelf: 'center', borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: t.colors.surface },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginTop: 10, backgroundColor: t.colors.borderStrong },
  content: { paddingHorizontal: 20, paddingTop: 16, gap: 14 },
  title: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3, lineHeight: 27, color: t.colors.textStrong },
}));
