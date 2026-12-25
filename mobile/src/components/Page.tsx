import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, errorMessage, isNetworkError } from '@/api/errors';
import { fixed, makeStyles, useTheme } from '@/theme';

import { ClockCover } from './Night';
import { PageHeader } from './PageHeader';
import { StateMessage } from './StateMessage';

/** What the page needs to know about a request. */
export interface Loading {
  isPending: boolean;
  isRefetching: boolean;
  error: Error | null;
  data: unknown;
  refetch: () => unknown;
}

interface PageProps {
  title: string;
  back: string;
  /** Everything the page is made of. Until all of it is here, the page says what it waits for. */
  needs: readonly Loading[];
  /** One sentence under the title. */
  lead?: string;
  actions?: ReactNode;
  /** What else stands on the black part. */
  top?: ReactNode;
  /** Stays at the bottom, under the thumb. */
  bar?: ReactNode;
  children?: ReactNode;
}

/** A page of work: the black top, what is on it, and a button at the bottom. Pulled down, it asks the server again. */
export function Page({ title, back, needs, lead, actions, top, bar, children }: PageProps) {
  const { colors, common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const again = () => needs.forEach((need) => void need.refetch());
  const failed = needs.find((need) => need.data === undefined && need.error !== null)?.error;
  const ready = needs.every((need) => need.data !== undefined);
  return (
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: 28 + (bar ? 0 : insets.bottom) }]}
        refreshControl={
          <RefreshControl
            refreshing={ready && needs.some((need) => need.isRefetching)}
            onRefresh={again}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
            progressViewOffset={insets.top}
            tintColor={fixed.mint}
          />
        }
      >
        <PageHeader title={title} back={back} actions={actions}>
          {lead ? <Text style={styles.lead}>{lead}</Text> : null}
          {top}
        </PageHeader>
        {ready ? children : failed ? <NotLoaded error={failed} onRetry={again} /> : <ActivityIndicator color={colors.accent} style={styles.wait} />}
      </ScrollView>
      {ready && bar ? <BottomBar>{bar}</BottomBar> : null}
      <ClockCover />
    </KeyboardAvoidingView>
  );
}

/** Why there is nothing on the page, and what to do. */
export function NotLoaded({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useTranslation();
  if (error instanceof ApiError && error.status === 403) return <StateMessage icon="lock" title={t('This is not for your role')} text={t('Your administrator can change what you may do.')} />;
  if (error instanceof ApiError && error.status === 404) return <StateMessage icon="search" title={t('Record not found.')} text={t('It was deleted or does not belong to you.')} />;
  const offline = isNetworkError(error);
  return <StateMessage icon={offline ? 'offline' : 'alert'} title={offline ? t('No connection') : t('Could not load it')} text={errorMessage(error)} onRetry={onRetry} />;
}

/** The place of the main button, over the gestures of the phone. */
export function BottomBar({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  scroll: { flexGrow: 1 },
  lead: { fontSize: 16, lineHeight: 23, color: fixed.nightText, marginTop: 6 },
  wait: { marginTop: 56 },
  bar: { gap: 8, paddingHorizontal: 16, paddingTop: 12, backgroundColor: t.colors.surface, borderTopWidth: 1, borderTopColor: t.colors.border },
}));
