// Ekrano antraštė: tamsi juosta su grįžimo nuoroda, pavadinimu ir veiksmais; tęsiasi ir po būsenos juosta.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

interface PageHeaderProps {
  title: string;
  /** Grįžimo nuorodos tekstas (pvz., „Mano išlaidos“); nėra – grįžimo nuorodos nerodome. */
  back?: string;
  /** Trumpas paaiškinimas po pavadinimu. */
  subtitle?: string;
  /** Veiksmų mygtukai dešinėje (pvz., „Taisyti“, „Ištrinti“). */
  actions?: ReactNode;
}

export function PageHeader({ title, back, subtitle, actions }: PageHeaderProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  /** Atidarius per nuorodą, ankstesnio ekrano gali nebūti – tada grįžtame į pradžią. */
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <View style={[styles.band, { paddingTop: insets.top + 10 }]}>
      {/* Tamsi juosta – šviesūs būsenos juostos simboliai abiejose temose. */}
      <StatusBar style="light" />
      {back && (
        <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Atgal: ${back}`} style={styles.back}>
          <Ionicons name="arrow-back" size={18} color={colors.inkText} />
          <Text style={styles.backText}>{back}</Text>
        </Pressable>
      )}
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  band: { backgroundColor: t.colors.ink, paddingHorizontal: 20, paddingBottom: 22, gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { fontSize: 15, color: t.colors.inkText },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  titleText: { flex: 1, gap: 4 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: '#ffffff' },
  subtitle: { fontSize: 15, color: t.colors.inkMuted },
  actions: { flexDirection: 'row', gap: 8 },
}));
