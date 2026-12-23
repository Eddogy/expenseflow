// The home screen: the amount to be paid back, a summary by status and expenses by month.
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, unwrap } from '@/api/client';
import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import type { ExpenseListItem, ExpenseStatus } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { LanguageButton } from '@/components/LanguageButton';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { StateMessage } from '@/components/StateMessage';
import { StatusBadge, StatusIcon } from '@/components/StatusBadge';
import type { TextKey } from '@/i18n';
import { formatMoney, greetingName } from '@/lib/format';
import { lacksDocument, monthTitle, statusLabel } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

const PAGE_SIZE = 20;

// Here a 403 means an account without a role or a linked employee, so we show our own explanation.
const NO_ACCESS_MESSAGE: TextKey = 'This account has no role yet. Ask your administrator.';

interface Section {
  title: string;
  data: ExpenseListItem[];
}

/** Expenses (already sorted, newest first) → sections by month. */
function groupByMonth(items: readonly ExpenseListItem[]): Section[] {
  const sections: Section[] = [];
  for (const item of items) {
    const title = monthTitle(item.expenseDate);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(item);
    else sections.push({ title, data: [item] });
  }
  return sections;
}

type Totals = { myExpenses: readonly { status: ExpenseStatus; count: number; sum: number }[] };

export default function MyExpensesScreen() {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const styles = useStyles();
  const { signOut } = useAuth();
  const router = useRouter();
  // Android draws over the whole screen: the list must not slide under the status and navigation bars.
  const insets = useSafeAreaInsets();

  const query = useInfiniteQuery({
    queryKey: ['expenses', 'mine'],
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/expenses', { params: { query: { page: pageParam, pageSize: PAGE_SIZE } } })),
    initialPageParam: 1,
    // There are more pages while fewer items are shown than exist; otherwise undefined (no more).
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });

  const pages = query.data?.pages;
  const items = useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages]);
  const sections = useMemo(() => groupByMonth(items), [items]);
  const noAccess = query.error instanceof ApiError && query.error.status === 403;
  const { refetch: refetchList, isStale: listStale, isFetching: listFetching, isError: listFailed } = query;
  const { refetch: refetchSummary } = dashboard;
  const refresh = useCallback(() => {
    void refetchList();
    void refetchSummary();
  }, [refetchList, refetchSummary]);

  // Coming back from another screen (e.g. after a new expense) the data is marked as out of date, so load it again.
  useFocusEffect(
    useCallback(() => {
      // After a failure (no connection) we do not retry by ourselves, or requests would never end; "Try again" stays on the screen.
      if (listStale && !listFetching && !listFailed) refresh();
    }, [listStale, listFetching, listFailed, refresh]),
  );

  return (
    <View style={common.screen}>
      <StatusBar style="light" />
      <View style={[styles.statusBar, { height: insets.top }]} />
      <SectionList
        sections={sections}
        keyExtractor={(e) => String(e.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: 32 + insets.bottom }]}
        ListHeaderComponent={
          <>
            <Band
              name={dashboard.data?.displayName}
              totals={noAccess ? undefined : dashboard.data}
              canSubmit={!noAccess}
              onNew={() => router.push('/new-expense')}
              onSignOut={() => void signOut()}
            />
            {/* The list is there, but refreshing failed: keep the old data and show a note. */}
            {query.isError && items.length > 0 && (
              <View style={styles.banner}>
                <Notice text={errorMessage(query.error)} />
              </View>
            )}
            {!noAccess && dashboard.data && <Summary totals={dashboard.data} />}
          </>
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        renderItem={({ item, index, section }) => (
          <ExpenseRow
            expense={item}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(item.id) } })}
          />
        )}
        renderSectionFooter={() => <View style={styles.sectionGap} />}
        refreshControl={
          <RefreshControl
            // isRefetching is also true while the next page loads; without this condition the refresh spinner would turn at the top.
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={refresh}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
            tintColor={colors.accent}
          />
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListEmptyComponent={
          query.isPending ? (
            <Text style={[common.muted, styles.loading]}>{t('Loading…')}</Text>
          ) : noAccess ? (
            <StateMessage icon="lock-closed-outline" title={t('This account has no expenses')} text={t(NO_ACCESS_MESSAGE)} />
          ) : query.isError ? (
            // After a failed load "No expenses yet" would be untrue, so we show the reason and an invitation to try again.
            <StateMessage
              icon={isNetworkError(query.error) ? 'cloud-offline-outline' : 'alert-circle-outline'}
              title={isNetworkError(query.error) ? t('No connection') : t('Could not load the expenses')}
              text={errorMessage(query.error)}
              onRetry={refresh}
            />
          ) : (
            <StateMessage icon="receipt-outline" title={t('No expenses yet')} text={t('Take a photo of a receipt and submit the first one.')} />
          )
        }
      />
    </View>
  );
}

interface BandProps {
  name: string | undefined;
  totals: Totals | undefined;
  /** Can this account submit expenses (without a role it cannot)? */
  canSubmit: boolean;
  onNew: () => void;
  onSignOut: () => void;
}

/** The dark header: logo, actions and the amount the company still has to pay back (submitted + approved). */
function Band({ name, totals, canSubmit, onNew, onSignOut }: BandProps) {
  const { t } = useTranslation();
  const { colors, scheme, toggle } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const sum = (status: ExpenseStatus) => totals?.myExpenses.find((row) => row.status === status)?.sum ?? 0;
  const owed = sum('Submitted') + sum('Approved');
  const first = name?.split(' ')[0];
  return (
    <View style={[styles.band, { paddingTop: insets.top + 10 }]}>
      <View style={styles.topBar}>
        <Logo size={34} textSize={20} />
        <View style={styles.topActions}>
          <Pressable
            style={styles.iconButton}
            onPress={toggle}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={scheme === 'dark' ? t('Switch to the light theme') : t('Switch to the dark theme')}
          >
            <Ionicons name={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.inkText} />
          </Pressable>
          <LanguageButton color={colors.inkText} />
          <Pressable style={styles.iconButton} onPress={onSignOut} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Sign out')}>
            <Ionicons name="log-out-outline" size={21} color={colors.inkText} />
          </Pressable>
          {canSubmit && (
            <Pressable
              style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
              onPress={onNew}
              accessibilityRole="button"
              accessibilityLabel={t('New expense')}
            >
              <Ionicons name="add" size={26} color={colors.onPrimary} />
            </Pressable>
          )}
        </View>
      </View>
      <Text style={styles.hello}>{first ? t('Hello, {{name}}', { name: greetingName(first) }) : t('Hello')}</Text>
      {totals && (
        <Text style={styles.owed}>
          {owed > 0 ? (
            <>
              {t('The company still owes you')} <Text style={styles.owedSum}>{formatMoney(owed)}</Text>.
            </>
          ) : (
            t('All your expenses have been paid.')
          )}
        </Text>
      )}
    </View>
  );
}

// The statuses on the path (without rejected): the bar and the columns show them in the order an expense travels.
const path: readonly { status: ExpenseStatus; note: TextKey }[] = [
  { status: 'Submitted', note: 'with the manager' },
  { status: 'Approved', note: 'with accounting' },
  { status: 'Paid', note: 'sent to you' },
];

/** Summary: the total, a bar by status, and the amount and count of each status. */
function Summary({ totals }: { totals: Totals }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const of = (status: ExpenseStatus) => totals.myExpenses.find((row) => row.status === status) ?? { count: 0, sum: 0 };
  const total = path.reduce((acc, { status: s }) => acc + of(s).sum, 0);
  const rejected = of('Rejected');
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>
        {/* The total counts only expenses on the path; rejected ones were returned to be corrected and are shown separately. */}
        {t('My expenses')} <Text style={styles.summaryTotal}>{t('{{total}} in total', { total: formatMoney(total) })}</Text>
      </Text>
      {/* The share of each status by amount. */}
      {total > 0 && (
        <View style={styles.bar}>
          {path.map(({ status: s }) =>
            of(s).sum > 0 ? <View key={s} style={[styles.barPart, { flex: of(s).sum, backgroundColor: colors.status[s] }]} /> : null,
          )}
        </View>
      )}
      <View style={styles.columns}>
        {path.map(({ status: s, note }) => (
          <View key={s} style={styles.column}>
            <View style={styles.columnHead}>
              <StatusIcon status={s} size={16} />
              <Text style={styles.columnLabel}>{statusLabel(s)}</Text>
            </View>
            <Text style={styles.columnSum}>{formatMoney(of(s).sum)}</Text>
            <Text style={styles.columnNote}>
              {t('{{count}} expenses', { count: of(s).count })}, {t(note)}
            </Text>
          </View>
        ))}
      </View>
      {rejected.count > 0 && (
        <View style={styles.rejected}>
          <View style={styles.columnHead}>
            <StatusIcon status="Rejected" size={16} />
            <Text style={styles.columnLabel}>{statusLabel('Rejected')}</Text>
          </View>
          <Text style={styles.columnSum}>{formatMoney(rejected.sum)}</Text>
          <Text style={styles.columnNote}>
            {t('{{count}} expenses', { count: rejected.count })}, {t('to be corrected')}
          </Text>
        </View>
      )}
    </View>
  );
}

/** One expense in the list: vendor, amount, date, project and status. */
function ExpenseRow({ expense: e, first, last, onPress }: { expense: ExpenseListItem; first: boolean; last: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('{{vendorName}}, {{amount}}, open the expense', { vendorName: e.vendorName, amount: formatMoney(e.amount) })}
      style={({ pressed }) => [styles.row, first && styles.rowFirst, last && styles.rowLast, !first && styles.rowDivider, pressed && styles.rowPressed]}
    >
      <View style={styles.rowTop}>
        <Text style={styles.vendor} numberOfLines={1}>
          {e.vendorName}
        </Text>
        <Text style={styles.amount}>{formatMoney(e.amount)}</Text>
      </View>
      <Text style={styles.meta}>
        #{e.id} · {e.expenseDate} · {e.projectCode}
      </Text>
      <View style={styles.rowStatus}>
        <StatusBadge status={e.status} />
        {lacksDocument(e) && (
          <View style={styles.missing}>
            <View style={styles.warnRing} />
            <Text style={styles.meta}>{t('No document')}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  list: { flexGrow: 1 },
  // A dark background under the status bar, so that the clock stays readable while scrolling.
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, backgroundColor: t.colors.ink },
  loading: { textAlign: 'center', paddingVertical: 32 },
  banner: { marginHorizontal: 16, marginTop: 16 },

  band: { backgroundColor: t.colors.ink, paddingHorizontal: 20, paddingBottom: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 22 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconButton: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  addButton: { width: 44, height: 44, borderRadius: 10, marginLeft: 4, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  hello: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: '#ffffff' },
  owed: { fontSize: 16, color: t.colors.inkText, marginTop: 6 },
  owedSum: { fontWeight: '700', color: '#ffffff' },

  summary: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8, gap: 14 },
  summaryTitle: { fontSize: 18, fontWeight: '700', color: t.colors.textStrong },
  summaryTotal: { fontSize: 15, fontWeight: '400', color: t.colors.muted },
  bar: { flexDirection: 'row', height: 8, gap: 3, borderRadius: 4, overflow: 'hidden' },
  barPart: { height: 8 },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 2 },
  columnHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  columnLabel: { fontSize: 14, fontWeight: '600', color: t.colors.textStrong },
  columnSum: { fontSize: 17, fontWeight: '700', color: t.colors.textStrong, fontVariant: ['tabular-nums'], marginTop: 2 },
  columnNote: { fontSize: 12, lineHeight: 16, color: t.colors.muted },
  rejected: { gap: 2, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.colors.border },

  sectionTitle: { fontSize: 13, fontWeight: '600', color: t.colors.muted, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  sectionGap: { height: 4 },
  row: {
    gap: 4,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: t.colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: t.colors.border,
  },
  rowPressed: { backgroundColor: t.colors.surface2 },
  rowFirst: { borderTopWidth: 1, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  rowLast: { borderBottomWidth: 1, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.borderStrong },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  vendor: { flex: 1, fontSize: 16, fontWeight: '600', color: t.colors.textStrong },
  amount: { fontSize: 16, fontWeight: '600', color: t.colors.textStrong, fontVariant: ['tabular-nums'] },
  meta: { fontSize: 13, color: t.colors.muted },
  rowStatus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  missing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  warnRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: t.colors.status.Submitted },
}));
