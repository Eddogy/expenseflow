// The administrator: who did what, the newest first. It can only be read.
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { auditQuery } from '@/api/queries';
import type { AuditEntry } from '@/api/types';
import { ClockCover } from '@/components/Night';
import { NotLoaded } from '@/components/Page';
import { PageHeader } from '@/components/PageHeader';
import { Ticket } from '@/components/Paper';
import { StateMessage } from '@/components/StateMessage';
import { auditActionLabel } from '@/lib/auditActions';
import { formatDateTimeLt } from '@/lib/format';
import { fixed, makeStyles, useTheme } from '@/theme';

/** Entries (already sorted, newest first) → days. */
function byDay(entries: readonly AuditEntry[]) {
  const days: { title: string; data: { entry: AuditEntry; time: string }[] }[] = [];
  for (const entry of entries) {
    const [day = '', time = ''] = formatDateTimeLt(entry.occurredAt).split(' ');
    const last = days[days.length - 1];
    if (last?.title === day) last.data.push({ entry, time });
    else days.push({ title: day, data: [{ entry, time }] });
  }
  return days;
}

export default function AuditScreen() {
  const { t } = useTranslation();
  const { colors, common, type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const query = useInfiniteQuery(auditQuery());
  const pages = query.data?.pages;
  const days = useMemo(() => byDay(pages?.flatMap((p) => p.items) ?? []), [pages]);
  return (
    <View style={common.screen}>
      <SectionList
        sections={days}
        keyExtractor={(item) => String(item.entry.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 28 + insets.bottom }}
        ListHeaderComponent={
          <PageHeader title={t('Audit log')} back={t('Home')}>
            <Text style={styles.lead}>{t('Who did what. Nobody can change or delete it.')}</Text>
          </PageHeader>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[type.section, styles.day]} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item: { entry, time }, index, section }) => (
          <Ticket first={index === 0} last={index === section.data.length - 1} style={styles.entry} accessible>
            <Text style={type.strong}>{auditActionLabel(entry.action)}</Text>
            <Text style={type.meta}>
              {time}, {entry.userName ?? t('the system')}
              {entry.entityType === 'Expense' && `, #${entry.entityId}`}
            </Text>
            {entry.details && <Text style={type.body}>{entry.details}</Text>}
          </Ticket>
        )}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
            progressViewOffset={insets.top}
            tintColor={fixed.mint}
          />
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={styles.more} /> : undefined}
        ListEmptyComponent={
          query.isPending ? (
            <ActivityIndicator color={colors.accent} style={styles.more} />
          ) : query.isError ? (
            <NotLoaded error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <StateMessage icon="clock" title={t('Nothing has happened yet')} text={t('Approvals, payments and changes of rights will be written down here.')} />
          )
        }
      />
      <ClockCover />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  lead: { fontSize: 16, lineHeight: 23, color: fixed.nightText, marginTop: 6 },
  day: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 10 },
  entry: { gap: 2 },
  more: { marginVertical: 28 },
}));
