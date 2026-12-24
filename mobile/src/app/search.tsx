// Search in my expenses. The server searches, because the phone has loaded only a part of them.
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage, isNetworkError } from '@/api/errors';
import { myExpensesQuery } from '@/api/queries';
import type { ExpenseStatus } from '@/api/types';
import { IconButton } from '@/components/Button';
import { ExpenseTicket } from '@/components/ExpenseTicket';
import { Night } from '@/components/Night';
import { useGoBack } from '@/components/PageHeader';
import { SearchBox } from '@/components/SearchBox';
import { StateMessage } from '@/components/StateMessage';
import type { TextKey } from '@/i18n';
import { fixed, makeStyles, useTheme } from '@/theme';

// Where the money is, in the order it travels
const places: readonly { status?: ExpenseStatus; label: TextKey }[] = [
  { label: 'All expenses' },
  { status: 'Rejected', label: 'To correct' },
  { status: 'Submitted', label: 'With your manager' },
  { status: 'Approved', label: 'With accounting' },
  { status: 'Paid', label: 'Paid to you' },
];

/** The value of a moment ago: the server is asked when the person stops typing, not after every letter. */
function useDelayed(value: string, ms: number): string {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return late;
}

export default function SearchScreen() {
  const { t } = useTranslation();
  const { common } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ status?: string }>();
  const [status, setStatus] = useState(() => places.find((p) => p.status && p.status === params.status)?.status);
  const [text, setText] = useState('');
  const search = useDelayed(text.trim(), 300);

  const query = useInfiniteQuery(myExpensesQuery(search, status));
  const found = query.data?.pages.flatMap((p) => p.items) ?? [];
  const count = query.data?.pages[0]?.totalCount ?? 0;

  return (
    <View style={common.screen}>
      <Night style={styles.top}>
        <View style={styles.bar}>
          <IconButton icon="arrowLeft" size={20} label={t('Back: {{back}}', { back: t('My expenses') })} color={fixed.nightText} onPress={goBack} />
          <View style={styles.field}>
            <SearchBox
              value={text}
              onChange={setText}
              autoFocus={!params.status}
              label={t('Search in my expenses')}
              placeholder={t('Vendor, project, amount or #number')}
            />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.places} contentContainerStyle={styles.placesRow}>
          {places.map((place) => {
            const chosen = place.status === status;
            return (
              <Pressable
                key={place.label}
                onPress={() => setStatus(place.status)}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                style={({ pressed }) => [styles.place, chosen && styles.placeChosen, pressed && styles.placePressed]}
              >
                <Text style={[styles.placeText, chosen && styles.placeTextChosen]} maxFontSizeMultiplier={1.5}>
                  {t(place.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Night>
      <FlatList
        data={found}
        keyExtractor={(e) => String(e.id)}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={Keyboard.dismiss}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        ListHeaderComponent={
          found.length > 0 ? (
            <Text style={styles.count} accessibilityLiveRegion="polite">
              {t('{{count}} expenses', { count })}
            </Text>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <ExpenseTicket
            expense={item}
            first={index === 0}
            last={index === found.length - 1}
            onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(item.id) } })}
          />
        )}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListEmptyComponent={
          query.isPending ? (
            <Text style={styles.count}>{t('Loading…')}</Text>
          ) : query.isError ? (
            <StateMessage
              icon={isNetworkError(query.error) ? 'offline' : 'alert'}
              title={isNetworkError(query.error) ? t('No connection') : t('Could not load the expenses')}
              text={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <StateMessage
              icon="search"
              title={t('Nothing found.')}
              text={search ? t('Try fewer words, a part of the name or the amount, e.g. 12.40.') : t('There are no such expenses now.')}
            />
          )
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  top: { paddingBottom: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -12 },
  field: { flex: 1 },
  places: { marginTop: 10, marginHorizontal: -20 },
  placesRow: { paddingHorizontal: 12 },
  place: { minHeight: 44, paddingHorizontal: 11, justifyContent: 'center', borderRadius: 8 },
  placeChosen: { backgroundColor: 'rgba(61,220,151,0.13)' },
  placePressed: { opacity: 0.7 },
  placeText: { fontSize: 15, fontWeight: '500', color: fixed.nightText },
  placeTextChosen: { fontWeight: '700', color: fixed.mint },
  list: { flexGrow: 1 },
  count: { fontSize: 15, color: t.colors.muted, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 },
}));
