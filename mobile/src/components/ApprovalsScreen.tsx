// Vadovo pradžios ekranas: išlaidos, kurios laukia sprendimo (patvirtinti arba atmesti).
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import type { components } from '@/api/schema';
import { useAuth } from '@/auth/useAuth';
import { Logo } from '@/components/Logo';
import { StateMessage } from '@/components/StateMessage';
import { formatMoney, vocative } from '@/lib/format';
import { categoryLabels } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

type QueueItem = components['schemas']['ApprovalQueueItem'];

export function ApprovalsScreen() {
  const { colors, common, scheme, toggle } = useTheme();
  const styles = useStyles();
  const { signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // useQuery viduje naudoja useEffect: duomenys kraunami atidarius ekraną.
  const queue = useQuery({ queryKey: ['approvals'], queryFn: () => unwrap(api.GET('/api/v1/approvals')) });
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });

  // Grįžus iš išlaidos peržiūros (patvirtinus ar atmetus) sąrašą atnaujiname.
  const { refetch } = queue;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const items = queue.data ?? [];
  const first = dashboard.data?.displayName.split(' ')[0];

  return (
    <View style={common.screen}>
      <StatusBar style="light" />
      {/* FlatList piešia tik ekrane matomas korteles, todėl sąrašas greitas ir su daug išlaidų. */}
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[styles.list, { paddingBottom: 32 + insets.bottom }]}
        ListHeaderComponent={
          <View style={[styles.band, { paddingTop: insets.top + 10 }]}>
            <View style={styles.topBar}>
              <Logo size={34} textSize={20} />
              <View style={styles.topActions}>
                <Pressable style={styles.iconButton} onPress={toggle} hitSlop={6} accessibilityRole="button" accessibilityLabel="Keisti temą">
                  <Ionicons name={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.inkText} />
                </Pressable>
                <Pressable style={styles.iconButton} onPress={() => void signOut()} hitSlop={6} accessibilityRole="button" accessibilityLabel="Atsijungti">
                  <Ionicons name="log-out-outline" size={21} color={colors.inkText} />
                </Pressable>
              </View>
            </View>
            <Text style={styles.hello}>{first ? `Labas, ${vocative(first)}` : 'Labas'}</Text>
            <Text style={styles.lead}>
              {queue.isSuccess ? `Jūsų sprendimo laukia: ${items.length}.` : 'Išlaidos, kurias reikia patvirtinti.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <QueueRow item={item} onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(item.id) } })} />
        )}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        refreshControl={
          <RefreshControl refreshing={queue.isRefetching} onRefresh={() => void refetch()} colors={[colors.accent]} tintColor={colors.accent} />
        }
        ListEmptyComponent={
          queue.isPending ? (
            <Text style={[common.muted, styles.loading]}>Įkeliama…</Text>
          ) : queue.isError ? (
            <StateMessage icon="alert-circle-outline" title="Nepavyko įkelti" text={errorMessage(queue.error)} onRetry={() => void refetch()} />
          ) : (
            <StateMessage icon="checkmark-done-outline" title="Viskas peržiūrėta" text="Naujų išlaidų tvirtinti nėra." />
          )
        }
      />
    </View>
  );
}

/** Viena laukianti išlaida: kas pateikė, pardavėjas, suma ir ar pridėtas dokumentas. */
function QueueRow({ item, onPress }: { item: QueueItem; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.employeeName}, ${formatMoney(item.amount)}, atidaryti`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.rowTop}>
        <Text style={styles.name} numberOfLines={1}>
          {item.employeeName}
        </Text>
        <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
      </View>
      <Text style={styles.vendor} numberOfLines={1}>
        {item.vendorName} · {categoryLabels[item.category]}
      </Text>
      <Text style={styles.meta}>
        #{item.id} · {item.expenseDate} · {item.projectCode}
        {item.receiptCount === 0 ? ' · be dokumento' : ''}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  list: { flexGrow: 1 },
  loading: { textAlign: 'center', paddingVertical: 32 },
  // Tamsi juosta viršuje – kaip darbuotojo pradžios ekrane.
  band: { backgroundColor: t.colors.ink, paddingHorizontal: 20, paddingBottom: 24, marginBottom: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 22 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconButton: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  hello: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: '#ffffff' },
  lead: { fontSize: 16, color: t.colors.inkText, marginTop: 6 },
  gap: { height: 10 },
  // Kortelė su rėmeliu: kiekviena išlaida atskirai, tarp jų – tarpas.
  row: {
    gap: 4,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  rowPressed: { backgroundColor: t.colors.surface2 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  name: { flex: 1, fontSize: 16, fontWeight: '600', color: t.colors.textStrong },
  amount: { fontSize: 16, fontWeight: '600', color: t.colors.textStrong, fontVariant: ['tabular-nums'] },
  vendor: { fontSize: 15, color: t.colors.text },
  meta: { fontSize: 13, color: t.colors.muted },
}));
