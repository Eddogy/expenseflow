// Pradžios ekranas: grąžintina suma, suvestinė pagal būsenas ir išlaidos pagal mėnesį.
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, unwrap } from '@/api/client';
import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import type { ExpenseListItem, ExpenseStatus } from '@/api/types';
import { useAuth } from '@/auth/useAuth';
import { ApprovalsScreen } from '@/components/ApprovalsScreen';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { StateMessage } from '@/components/StateMessage';
import { StatusBadge, StatusIcon, statusLabels } from '@/components/StatusBadge';
import { demoRole } from '@/demo/demoMode';
import { formatMoney, vocative } from '@/lib/format';
import { monthTitle } from '@/lib/labels';
import { matchesSearch } from '@/lib/search';
import { makeStyles, useTheme } from '@/theme';

const PAGE_SIZE = 20;

// 403 čia reiškia paskyrą be vaidmens ar be susieto darbuotojo, todėl rodome savo paaiškinimą.
const NO_ACCESS_MESSAGE = 'Šiai paskyrai dar nepriskirtas vaidmuo. Kreipkitės į administratorių.';

interface Section {
  title: string;
  data: ExpenseListItem[];
}

/** Išlaidos (jau surikiuotos nuo naujausių) → skyriai pagal mėnesį. */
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

/** Pradžia pagal vaidmenį: vadovui – laukiančios tvirtinimo, darbuotojui – jo išlaidos. */
export default function HomeScreen() {
  return demoRole() === 'manager' ? <ApprovalsScreen /> : <MyExpensesScreen />;
}

function MyExpensesScreen() {
  const { colors, common } = useTheme();
  const styles = useStyles();
  const { signOut } = useAuth();
  const router = useRouter();
  // Android piešia per visą ekraną: sąrašas neturi lįsti po būsenos ir navigacijos juostomis.
  const insets = useSafeAreaInsets();

  const query = useInfiniteQuery({
    queryKey: ['expenses', 'mine'],
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/expenses', { params: { query: { page: pageParam, pageSize: PAGE_SIZE } } })),
    initialPageParam: 1,
    // Dar yra puslapių, kol parodyta mažiau įrašų nei iš viso; kitaip – undefined (daugiau nebus).
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });

  const pages = query.data?.pages;
  const items = useMemo(() => pages?.flatMap((p) => p.items) ?? [], [pages]);
  // Paieška vyksta telefone, jau įkeltame sąraše: kiekvienas įvestas simbolis iškart filtruoja eilutes.
  const [search, setSearch] = useState('');
  const found = useMemo(() => items.filter((e) => matchesSearch(e, search)), [items, search]);
  const sections = useMemo(() => groupByMonth(found), [found]);
  const noAccess = query.error instanceof ApiError && query.error.status === 403;
  const { refetch: refetchList, isStale: listStale, isFetching: listFetching, isError: listFailed } = query;
  const { refetch: refetchSummary } = dashboard;
  const refresh = useCallback(() => {
    void refetchList();
    void refetchSummary();
  }, [refetchList, refetchSummary]);

  // Grįžus iš kito ekrano (pvz., pateikus naują išlaidą) duomenys pažymėti pasenusiais – parsisiunčiame iš naujo.
  useFocusEffect(
    useCallback(() => {
      // Nepavykus (nėra ryšio) automatiškai nekartojame – kitaip užklausos eitų be galo; lieka „Bandyti dar kartą“.
      if (listStale && !listFetching && !listFailed) refresh();
    }, [listStale, listFetching, listFailed, refresh]),
  );

  return (
    <View style={common.screen}>
      <StatusBar style="light" />
      <View style={[styles.statusBar, { height: insets.top }]} />
      {/* SectionList – tas pats FlatList, tik su skyriais pagal mėnesį; piešia tik ekrane matomas eilutes. */}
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
            {/* Sąrašas jau yra, bet atnaujinti nepavyko: paliekame senus duomenis ir rodome pastabą. */}
            {query.isError && items.length > 0 && (
              <View style={styles.banner}>
                <Notice text={errorMessage(query.error)} />
              </View>
            )}
            {!noAccess && dashboard.data && <Summary totals={dashboard.data} />}
            {items.length > 0 && (
              <View style={styles.search}>
                <Ionicons name="search" size={20} color={colors.muted} />
                <TextInput
                  style={styles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Ieškoti: pardavėjas, aprašymas, suma…"
                  placeholderTextColor={colors.placeholder}
                  autoCorrect={false}
                  returnKeyType="search"
                  accessibilityLabel="Ieškoti išlaidų"
                />
                {search !== '' && (
                  <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Išvalyti paiešką">
                    <Ionicons name="close-circle" size={20} color={colors.muted} />
                  </Pressable>
                )}
              </View>
            )}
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
            // isRefetching tampa „true“ ir kraunant kitą puslapį – be šios sąlygos viršuje sukiotųsi atnaujinimo skritulys.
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
            <Text style={[common.muted, styles.loading]}>Įkeliama…</Text>
          ) : noAccess ? (
            <StateMessage icon="lock-closed-outline" title="Šios paskyros išlaidų nėra" text={NO_ACCESS_MESSAGE} />
          ) : query.isError ? (
            // Nepavykus įkelti „Išlaidų dar nėra“ būtų netiesa – rodome priežastį ir kvietimą bandyti dar kartą.
            <StateMessage
              icon={isNetworkError(query.error) ? 'cloud-offline-outline' : 'alert-circle-outline'}
              title={isNetworkError(query.error) ? 'Nėra ryšio' : 'Nepavyko įkelti išlaidų'}
              text={errorMessage(query.error)}
              onRetry={refresh}
            />
          ) : items.length > 0 ? (
            // Išlaidų yra, bet nė viena netinka paieškai.
            <StateMessage icon="search-outline" title="Nieko nerasta" text={`Pagal „${search.trim()}“ išlaidų nėra. Pabandykite kitą žodį.`} />
          ) : (
            <StateMessage icon="receipt-outline" title="Išlaidų dar nėra" text="Nufotografuokite čekį ir pateikite pirmą išlaidą." />
          )
        }
      />
    </View>
  );
}

interface BandProps {
  name: string | undefined;
  totals: Totals | undefined;
  /** Ar paskyra gali teikti išlaidas (be vaidmens – ne). */
  canSubmit: boolean;
  onNew: () => void;
  onSignOut: () => void;
}

/** Tamsi juosta: logotipas, veiksmai ir suma, kurią įmonė dar grąžins (pateikta + patvirtinta). */
function Band({ name, totals, canSubmit, onNew, onSignOut }: BandProps) {
  const { colors, scheme, toggle } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const sum = (status: ExpenseStatus) => totals?.myExpenses.find((t) => t.status === status)?.sum ?? 0;
  const owed = sum('Pateikta') + sum('Patvirtinta');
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
            accessibilityLabel={scheme === 'dark' ? 'Įjungti šviesią temą' : 'Įjungti tamsią temą'}
          >
            <Ionicons name={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={20} color={colors.inkText} />
          </Pressable>
          <Pressable style={styles.iconButton} onPress={onSignOut} hitSlop={6} accessibilityRole="button" accessibilityLabel="Atsijungti">
            <Ionicons name="log-out-outline" size={21} color={colors.inkText} />
          </Pressable>
          {canSubmit && (
            <Pressable
              style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
              onPress={onNew}
              accessibilityRole="button"
              accessibilityLabel="Nauja išlaida"
            >
              <Ionicons name="add" size={26} color={colors.onPrimary} />
            </Pressable>
          )}
        </View>
      </View>
      <Text style={styles.hello}>{first ? `Labas, ${vocative(first)}` : 'Labas'}</Text>
      {totals && (
        <Text style={styles.owed}>
          {owed > 0 ? (
            <>
              Įmonė jums dar grąžins <Text style={styles.owedSum}>{formatMoney(owed)}</Text>.
            </>
          ) : (
            'Visos išlaidos apmokėtos – įmonė jums nieko neskolinga.'
          )}
        </Text>
      )}
    </View>
  );
}

// Kelio būsenos (be atmestų): juostoje ir stulpeliuose rodomos ta pačia tvarka kaip išlaida keliauja.
const pathStatuses: readonly ExpenseStatus[] = ['Pateikta', 'Patvirtinta', 'Apmoketa'];
const pathNotes: Record<string, string> = { Pateikta: 'laukia vadovo', Patvirtinta: 'laukia buhalterijos', Apmoketa: 'pervesta jums' };

/** Suvestinė: bendra suma, juosta pagal būsenas ir kiekvienos būsenos suma bei kiekis. */
function Summary({ totals }: { totals: Totals }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const of = (status: ExpenseStatus) => totals.myExpenses.find((t) => t.status === status) ?? { count: 0, sum: 0 };
  const total = pathStatuses.reduce((acc, s) => acc + of(s).sum, 0);
  const rejected = of('Atmesta');
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>
        {/* „Iš viso“ – tik kelyje esančios; atmestos grąžintos taisyti ir rodomos atskirai. */}
        Mano išlaidos <Text style={styles.summaryTotal}>iš viso {formatMoney(total)}</Text>
      </Text>
      {/* Kiekvienos būsenos dalis pagal sumą. */}
      {total > 0 && (
        <View style={styles.bar}>
          {pathStatuses.map((s) =>
            of(s).sum > 0 ? <View key={s} style={[styles.barPart, { flex: of(s).sum, backgroundColor: colors.status[s] }]} /> : null,
          )}
        </View>
      )}
      <View style={styles.columns}>
        {pathStatuses.map((s) => (
          <View key={s} style={styles.column}>
            <View style={styles.columnHead}>
              <StatusIcon status={s} size={16} />
              <Text style={styles.columnLabel}>{statusLabels[s]}</Text>
            </View>
            <Text style={styles.columnSum}>{formatMoney(of(s).sum)}</Text>
            <Text style={styles.columnNote}>
              {of(s).count} {countWord(of(s).count)}, {pathNotes[s]}
            </Text>
          </View>
        ))}
      </View>
      {rejected.count > 0 && (
        <View style={styles.rejected}>
          <View style={styles.columnHead}>
            <StatusIcon status="Atmesta" size={16} />
            <Text style={styles.columnLabel}>Atmesta</Text>
          </View>
          <Text style={styles.columnSum}>{formatMoney(rejected.sum)}</Text>
          <Text style={styles.columnNote}>
            {rejected.count} {countWord(rejected.count)}, grąžinta taisyti
          </Text>
        </View>
      )}
    </View>
  );
}

/** „1 išlaida“, „2 išlaidos“, „10 išlaidų“ – lietuviški linksniai pagal skaičių. */
function countWord(n: number): string {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return 'išlaida';
  if (last >= 2 && last <= 9 && (lastTwo < 12 || lastTwo > 19)) return 'išlaidos';
  return 'išlaidų';
}

/** Viena išlaidos eilutė: pardavėjas, suma, data, projektas ir būsena. */
function ExpenseRow({ expense: e, first, last, onPress }: { expense: ExpenseListItem; first: boolean; last: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${e.vendorName}, ${formatMoney(e.amount)}, atidaryti išlaidą`}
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
        {e.receiptCount === 0 && (
          <View style={styles.missing}>
            <View style={styles.warnRing} />
            <Text style={styles.meta}>Be dokumento</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  list: { flexGrow: 1 },
  // Tamsus fonas po būsenos juosta, kad slenkant laikrodis liktų įskaitomas.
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

  // Paieškos laukas: ikona, tekstas ir „išvalyti“ vienoje eilutėje, rėmelis kaip kitų laukų.
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 10,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: t.colors.textStrong },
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
  warnRing: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: t.colors.status.Pateikta },
}));
