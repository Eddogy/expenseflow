// Home: how much the company still owes, what waits for the person, and all expenses by month. The camera is one tap away.
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import { dashboardQuery, myExpensesQuery } from '@/api/queries';
import type { Dashboard, ExpenseListItem } from '@/api/types';
import { AccountSheet } from '@/components/AccountSheet';
import { IconButton } from '@/components/Button';
import { ExpenseTicket } from '@/components/ExpenseTicket';
import { Logo } from '@/components/Logo';
import { NewExpenseBar } from '@/components/NewExpenseBar';
import { FlowBackground } from '@/components/FlowBackground';
import { ClockCover, Night } from '@/components/Night';
import { Notice } from '@/components/Notice';
import { StateMessage } from '@/components/StateMessage';
import { ToFix } from '@/components/ToFix';
import { WaitingExpenses } from '@/components/WaitingExpenses';
import { Work } from '@/components/Work';
import { formatDateTimeLt, formatMoney, greetingName } from '@/lib/format';
import { monthTitle } from '@/lib/labels';
import { photoTakenBeforeRestart } from '@/lib/photo';
import { useOutboxSending, useWaitingExpenses } from '@/offline/useOutbox';
import { fixed, makeStyles, useTheme } from '@/theme';

const SEARCH_FROM = 9; // fewer expenses are seen at a glance

interface Month {
  title: string;
  data: ExpenseListItem[];
}

/** Expenses (already sorted, newest first) → months. */
function byMonth(items: readonly ExpenseListItem[]): Month[] {
  const months: Month[] = [];
  for (const item of items) {
    const title = monthTitle(item.expenseDate);
    const last = months[months.length - 1];
    if (last?.title === title) last.data.push(item);
    else months.push({ title, data: [item] });
  }
  return months;
}

/** Without a connection the screen keeps trying, so nobody has to pull it down again and again. */
const untilConnected = (query: { state: { error: Error | null } }) => (isNetworkError(query.state.error) ? 15_000 : false);

export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors, common, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const query = useInfiniteQuery({ ...myExpensesQuery(), refetchInterval: untilConnected });
  const dashboard = useQuery({ ...dashboardQuery(), refetchInterval: untilConnected });
  const pages = query.data?.pages;
  const items = useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages]);
  const months = useMemo(() => byMonth(items), [items]);
  // Here a 403 means an account without a role or an employee
  const noAccess = query.error instanceof ApiError && query.error.status === 403;

  const { refetch: refetchList, isStale, isFetching, isError } = query;
  const { refetch: refetchTotals } = dashboard;
  const sendWaiting = useOutboxSending();
  const refresh = useCallback(() => {
    void refetchList();
    void refetchTotals();
    void sendWaiting();
  }, [refetchList, refetchTotals, sendWaiting]);

  // Back from another screen. After a failure nothing is repeated by itself, or requests would never end
  useFocusEffect(
    useCallback(() => {
      if (isStale && !isFetching && !isError) refresh();
    }, [isStale, isFetching, isError, refresh]),
  );

  useEffect(() => {
    void photoTakenBeforeRestart()
      .then((photo) => photo && router.push({ pathname: '/new-expense', params: { photo } }))
      .catch(() => undefined);
  }, [router]);

  return (
    <View style={common.screen}>
      <SectionList
        sections={months}
        keyExtractor={(e) => String(e.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: 112 + insets.bottom }]}
        ListHeaderComponent={
          <>
            <Top dashboard={dashboard.data} items={items} canSearch={(pages?.[0]?.totalCount ?? 0) >= SEARCH_FROM} />
            {/* The list is there, but refreshing failed: the old data stays */}
            {query.isError && items.length > 0 && (
              <View style={styles.banner}>
                {isNetworkError(query.error) ? (
                  <Notice icon="offline" tone="warning" text={t('No connection. This is how it was on {{time}}.', { time: formatDateTimeLt(new Date(query.dataUpdatedAt).toISOString()) })} />
                ) : (
                  <Notice text={errorMessage(query.error)} tone="warning" />
                )}
              </View>
            )}
            {dashboard.data && <Work dashboard={dashboard.data} />}
            <WaitingExpenses />
          </>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[type.section, styles.month]} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item, index, section }) => (
          <ExpenseTicket
            expense={item}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(item.id) } })}
          />
        )}
        refreshControl={
          <RefreshControl
            // isRefetching is also true while the next page loads; that must not turn the sign at the top
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={refresh}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
            progressViewOffset={insets.top}
            tintColor={fixed.mint}
          />
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListEmptyComponent={
          query.isPending ? (
            <Text style={[type.meta, styles.loading]}>{t('Loading…')}</Text>
          ) : noAccess ? (
            <StateMessage icon="lock" title={t('This account has no expenses')} text={t('This account has no role yet. Ask your administrator.')} />
          ) : query.isError ? (
            <StateMessage
              icon={isNetworkError(query.error) ? 'offline' : 'alert'}
              title={isNetworkError(query.error) ? t('No connection') : t('Could not load the expenses')}
              text={errorMessage(query.error)}
              onRetry={refresh}
            />
          ) : (
            <StateMessage icon="receipt" title={t('No expenses yet')} text={t('Paid for something at work? Take a photo of the receipt and get the money back.')} />
          )
        }
      />
      <ClockCover />
      {!noAccess && <NewExpenseBar />}
    </View>
  );
}

interface TopProps {
  dashboard: Dashboard | undefined;
  items: readonly ExpenseListItem[];
  canSearch: boolean;
}

/** The black top: the money that is on its way, and the expenses that wait for the person. */
function Top({ dashboard, items, canSearch }: TopProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const router = useRouter();
  const [account, setAccount] = useState(false);
  const sum = (status: ExpenseListItem['status']) => dashboard?.myExpenses.find((row) => row.status === status)?.sum ?? 0;
  const [submitted, approved] = [sum('Submitted'), sum('Approved')];
  const owed = submitted + approved;
  const name = dashboard?.displayName ?? '';
  const waiting = useWaitingExpenses().length;
  return (
    <Night style={styles.top}>
      <View style={styles.bar}>
        <Logo size={36} live />
        <View style={styles.icons}>
          {canSearch && <IconButton icon="search" label={t('Search')} color={fixed.nightText} onPress={() => router.push('/search')} />}
          <IconButton icon="user" label={t('My account')} color={fixed.nightText} onPress={() => setAccount(true)} />
        </View>
      </View>
      <View style={styles.words}>
        {/* The money flows past the amount: below the greeting, and never behind the receipt */}
        <View style={styles.flow}>
          <FlowBackground height={118} down={8} />
        </View>
        {dashboard && (
          <>
            <Text style={styles.hello}>
              {t('Hello, {{name}}.', { name: greetingName(name.split(' ')[0] ?? '') })} {owed > 0 ? t('The company still owes you') : ''}
            </Text>
            <Text style={owed > 0 ? styles.owed : styles.settled} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.3} accessibilityRole="header">
              {owed > 0 ? formatMoney(owed) : dashboard.myExpenses.some((s) => s.count > 0) ? t('Everything is paid back') : t('Nothing to pay back yet')}
            </Text>
            {owed > 0 && (
              <Text style={styles.where}>
                {[submitted > 0 && t('With your manager: {{sum}}', { sum: formatMoney(submitted) }), approved > 0 && t('With accounting: {{sum}}', { sum: formatMoney(approved) })]
                  .filter(Boolean)
                  .join('\n')}
              </Text>
            )}
          </>
        )}
      </View>
      {dashboard && <ToFix attention={dashboard.attention} items={items} />}
      <AccountSheet
        open={account}
        onClose={() => setAccount(false)}
        name={name}
        signOutWarning={waiting > 0 ? t('Expenses on this phone that are not sent yet: {{number}}. If you sign out, they will be deleted.', { number: waiting }) : undefined}
      />
    </Night>
  );
}

const useStyles = makeStyles(() => ({
  list: { flexGrow: 1 },
  banner: { marginHorizontal: 20, marginTop: 18 },
  loading: { paddingHorizontal: 20, paddingVertical: 32 },
  month: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 10 },

  top: { paddingBottom: 26 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  icons: { flexDirection: 'row', marginRight: -10 },
  flow: { position: 'absolute', top: 0, bottom: -18, left: -20, right: -20 },
  words: { minHeight: 128, justifyContent: 'center', paddingTop: 14, gap: 2 },
  hello: { fontSize: 17, lineHeight: 24, color: fixed.nightText },
  owed: { fontSize: 46, fontWeight: '700', letterSpacing: -1.6, lineHeight: 56, color: fixed.white, fontVariant: ['tabular-nums'] },
  settled: { fontSize: 32, fontWeight: '700', letterSpacing: -0.8, lineHeight: 42, color: fixed.white },
  where: { fontSize: 15, lineHeight: 22, color: fixed.nightMuted },
}));
