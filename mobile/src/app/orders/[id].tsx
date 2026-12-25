// One payment order: what the bank says about it now, and who gets how much.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { paymentOrderQuery, refreshExpenses } from '@/api/queries';
import { serverAddress } from '@/api/serverAddress';
import type { PaymentOrder } from '@/api/types';
import { Button } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { Page } from '@/components/Page';
import { Slip, SlipDash, SlipLine, Stamp } from '@/components/Paper';
import { DemoBank } from '@/demo/DemoBank';
import { isDemonstration } from '@/demo/server';
import { formatAmount, formatDateTimeLt, formatIban, formatMoney } from '@/lib/format';
import { askAgainAfter, orderState } from '@/lib/orderState';
import { fixed, fontFiles, makeStyles, useTheme } from '@/theme';

export default function OrderScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const client = useQueryClient();
  const { id, bank } = useLocalSearchParams<{ id: string; bank?: 'now' }>();
  const query = useQuery({ ...paymentOrderQuery(Number(id)), refetchInterval: (q) => askAgainAfter(q.state.data) });
  const order = query.data;
  const { refetch } = query;

  // The page of a real bank opens in the browser of the phone, and this one asks what has been decided there
  const [demoBank, setDemoBank] = useState<string | null>(null);
  const goToBank = useCallback(async (address: string) => {
    if (isDemonstration(serverAddress())) setDemoBank(address);
    else await WebBrowser.openBrowserAsync(address);
  }, []);
  const closeBank = useCallback(() => {
    setDemoBank(null);
    void refetch();
  }, [refetch]);

  // Straight from "Pay" the bank opens by itself, once
  const sent = useRef(bank !== 'now');
  const address = order?.confirmUrl ?? null;
  useEffect(() => {
    if (sent.current || address === null) return;
    sent.current = true;
    void goToBank(address);
  }, [address, goToBank]);

  const isOver = order?.status === 'Finished' || order?.status === 'Cancelled';
  useEffect(() => {
    if (isOver) void refreshExpenses(client);
  }, [isOver, client]);

  return (
    <Page title={t('Payment order')} back={t('Payments')} needs={[{ ...query, isRefetching: false }]} lead={order?.number}>
      {order && (
        <View style={styles.content}>
          <Progress order={order} onBank={() => order.confirmUrl && void goToBank(order.confirmUrl)} />
          <OrderSlip order={order} />
        </View>
      )}
      <DemoBank address={demoBank} onClose={closeBank} />
    </Page>
  );
}

/** One sentence about what happens now, one explanation, and what the person can do. */
function Progress({ order, onBank }: { order: PaymentOrder; onBank: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const { toast, confirm } = useFeedback();
  const total = formatMoney(order.total);
  const act = useMutation({
    mutationFn: (what: 'cancel' | 'paid') => {
      const params = { params: { path: { id: order.id } } };
      return unwrap(what === 'cancel' ? api.POST('/api/v1/payments/orders/{id}/cancel', params) : api.POST('/api/v1/payments/orders/{id}/paid', params));
    },
    onSuccess: (changed) => client.setQueryData(paymentOrderQuery(order.id).queryKey, changed),
    onError: async (error) => {
      toast(errorMessage(error), 'danger');
      await client.invalidateQueries({ queryKey: paymentOrderQuery(order.id).queryKey }); // somebody may have decided already
    },
  });

  /** Here a person is believed, not the bank, so the question names the amount. */
  async function markPaid() {
    const ok = await confirm({
      title: t('The bank has paid'),
      text: t('Has {{total}} left the account of the company? All expenses of the order become paid, and this cannot be undone.', { total }),
      confirmLabel: t('Yes, it is paid'),
    });
    if (ok) act.mutate('paid');
  }

  const cancel = order.canDecide && <Button title={t('Cancel the order')} variant="quiet" disabled={act.isPending} onPress={() => act.mutate('cancel')} />;
  const toBank = <Button title={t('Go to the bank')} icon="arrowRight" onPress={onBank} />;
  const done = <Button title={t('Back to payments')} variant="second" onPress={() => (router.canGoBack() ? router.back() : router.replace('/payments'))} />;

  switch (orderState(order)) {
    case 'confirm':
      return (
        <Panel title={t('Confirm it in the bank')} text={t('The bank has the order, but it will pay only after you confirm it there.')}>
          {toBank}
          {cancel}
        </Panel>
      );
    case 'someoneElse':
      return (
        <Panel title={t('{{name}} has to confirm it', { name: order.requestedByName })} text={t('Only the person who made the order can confirm it in the bank.')} waiting>
          {cancel}
        </Panel>
      );
    case 'paying':
      return <Panel title={t('The bank is paying')} text={t('It usually takes a few seconds. You can close this page: the answer will be written down anyway.')} waiting />;
    case 'silent':
      return (
        <Panel title={t('The bank is not answering')} text={t('Nothing is lost. The order stays here, and the bank is asked again and again until it answers.')} waiting>
          {order.confirmUrl !== null && order.status === 'Waiting' && toBank}
        </Panel>
      );
    case 'unknown':
      return (
        <Panel
          title={t('The bank does not know this order')}
          text={
            order.canDecide
              ? t('Look at the account of the company: has this money left? Until you answer, these expenses cannot be paid again.')
              : t('Another person has to look at the account of the company and decide, because your own expense is in this order.')
          }
        >
          {order.canDecide && (
            <>
              <Button title={t('The bank has paid')} busy={act.isPending} onPress={() => void markPaid()} />
              <Button title={t('No, cancel the order')} variant="second" disabled={act.isPending} onPress={() => act.mutate('cancel')} />
            </>
          )}
        </Panel>
      );
    case 'file':
      return (
        <Panel title={t('Give the file to your bank')} text={t('The file is on the website of ExpenseFlow. When the money has left the account, say so here.')}>
          {order.canDecide && <Button title={t('The bank has paid')} busy={act.isPending} onPress={() => void markPaid()} />}
          {cancel}
        </Panel>
      );
    case 'paid':
      return (
        <Panel title={t('The money is on its way')} text={t('{{count}} expenses are paid, {{total}} in total.', { count: order.lines.length, total: formatMoney(order.paidTotal) })}>
          {done}
        </Panel>
      );
    case 'partly':
      return (
        <Panel title={t('The bank paid only a part')} text={t('{{total}} is paid. The refused expenses are back in the list, each with its reason.', { total: formatMoney(order.paidTotal) })}>
          {done}
        </Panel>
      );
    case 'refused':
      return (
        <Panel title={t('The bank refused the order')} text={t('No money has left. The expenses are back in the list.')}>
          {done}
        </Panel>
      );
    case 'cancelled':
      return (
        <Panel title={t('The order is cancelled')} text={t('No money has left. The expenses are back in the list.')}>
          {done}
        </Panel>
      );
  }
}

/** A screen reader hears when the answer of the bank changes the sentence. */
function Panel({ title, text, waiting = false, children }: { title: string; text: string; waiting?: boolean; children?: ReactNode }) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.panel}>
      <View style={styles.sentence} accessibilityLiveRegion="polite">
        {waiting && <ActivityIndicator color={colors.accent} />}
        <Text style={[type.title, styles.title]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Text style={type.body}>{text}</Text>
      {children}
    </View>
  );
}

/** The order as a receipt: who gets how much, and under each name what the bank said about it. */
function OrderSlip({ order }: { order: PaymentOrder }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const state = orderState(order);
  const stamp = state === 'paid' ? t('Paid') : state === 'partly' ? t('Partly paid') : state === 'refused' ? t('Refused') : state === 'cancelled' ? t('Cancelled') : null;
  return (
    <Slip>
      <Text style={styles.shop}>{order.requestedByName}</Text>
      <Text style={styles.center}>{formatDateTimeLt(order.requestedAt)}</Text>
      <SlipDash />
      {order.lines.map((line) => (
        <View key={line.expenseId} style={styles.line}>
          <SlipLine left={line.employeeName} right={formatAmount(line.amount)} />
          <Text style={styles.small}>{formatIban(line.iban)}</Text>
          <Text style={styles.small}>
            #{line.expenseId} {line.vendorName}
          </Text>
          {line.reference !== null && <Text style={styles.small}>{t('Payment no. {{paymentReference}}', { paymentReference: line.reference })}</Text>}
          {line.reason !== null && <Text style={[styles.small, styles.refused]}>{line.reason}</Text>}
        </View>
      ))}
      <SlipDash />
      <SlipLine left={t('TOTAL EUR')} right={formatAmount(order.total)} total />
      {state === 'partly' && <SlipLine left={t('PAID EUR')} right={formatAmount(order.paidTotal)} />}
      {stamp && <Stamp text={stamp} color={state === 'paid' ? fixed.slipGreen : fixed.slipRed} style={styles.stamp} />}
    </Slip>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: 16, gap: 20 },
  panel: { gap: 12, padding: 16, borderRadius: 12, backgroundColor: t.colors.surface },
  sentence: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, lineHeight: 28 },
  shop: { fontFamily: fontFiles.monoBold, fontSize: 15, lineHeight: 21, textAlign: 'center', color: fixed.slipInk },
  center: { fontFamily: fontFiles.mono, fontSize: 13, lineHeight: 20, textAlign: 'center', color: fixed.slipInk },
  line: { marginBottom: 8 },
  small: { fontFamily: fontFiles.mono, fontSize: 12, lineHeight: 18, color: fixed.slipInk },
  refused: { color: fixed.slipRed },
  stamp: { alignSelf: 'center', marginTop: 12, marginBottom: 4 },
}));
