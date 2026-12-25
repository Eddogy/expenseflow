// The accountant: who waits for money. What is ticked becomes one order, and the bank asks to confirm it.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { meQuery, paymentDeskQuery, paymentOrderQuery, paymentsQuery, refreshExpenses } from '@/api/queries';
import type { PaymentItem, PaymentOrder } from '@/api/types';
import { Button, IconButton } from '@/components/Button';
import { useFeedback } from '@/components/Feedback';
import { Icon } from '@/components/Icon';
import { NameAndAmount } from '@/components/NameAndAmount';
import { Page } from '@/components/Page';
import { Ticket } from '@/components/Paper';
import { StateMessage } from '@/components/StateMessage';
import { Tick } from '@/components/Tick';
import { formatDateTimeLt, formatIban, formatMoney } from '@/lib/format';
import { orderState } from '@/lib/orderState';
import { byPerson, oldest, totalOf, type Payee } from '@/lib/queue';
import { makeStyles, useTheme } from '@/theme';

export default function PaymentsScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const payments = useQuery(paymentsQuery());
  const desk = useQuery(paymentDeskQuery());
  // A tick belongs to what the person has seen: if the expense changes, its tick is gone
  const [ticks, setTicks] = useState<ReadonlyMap<number, string>>(() => new Map());

  const items = payments.data ?? [];
  const payable = items.filter((p) => p.canPay);
  const chosen = payable.filter((p) => ticks.get(p.id) === p.rowVersion);
  const orders = desk.data?.openOrders ?? [];
  const lead =
    payable.length > 0
      ? t('{{count}} people wait for their money, the first since {{date}}.', {
          count: new Set(payable.map((p) => p.employeeId)).size,
          date: oldest(payable.flatMap((p) => (p.approvedAt ? [formatDateTimeLt(p.approvedAt).slice(0, 10)] : []))),
        })
      : undefined;

  function tick(list: readonly PaymentItem[], on: boolean) {
    const next = new Map(ticks);
    for (const p of list) {
      if (on) next.set(p.id, p.rowVersion);
      else next.delete(p.id);
    }
    setTicks(next);
  }

  const bar =
    payable.length === 0 ? null : chosen.length === 0 ? (
      <Button title={t('Select all {{count}}', { count: payable.length })} variant="second" onPress={() => tick(payable, true)} />
    ) : desk.data?.canPayThroughBank ? (
      <Pay items={chosen} />
    ) : (
      <Text style={type.body}>{t('Your company pays with a file for the bank. It is made on the website, on a computer.')}</Text>
    );

  return (
    <Page title={t('Payments')} back={t('Home')} needs={[payments, desk]} lead={lead} bar={bar}>
      {orders.length > 0 && <OpenOrders orders={orders} />}
      {items.length === 0 && (
        <StateMessage
          icon="tick"
          title={t('Everything is paid')}
          text={orders.length > 0 ? t('Nothing else waits for payment.') : t('All approved expenses are paid. New ones will appear here once managers approve them.')}
        />
      )}
      {byPerson(items).map((person) => (
        <PersonToPay key={person.id} person={person} chosen={chosen} onTick={tick} />
      ))}
    </Page>
  );
}

/** One person: the account and the sum on the first ticket, their expenses on the others. */
function PersonToPay({ person, chosen, onTick }: { person: Payee; chosen: readonly PaymentItem[]; onTick: (list: readonly PaymentItem[], on: boolean) => void }) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const myId = useQuery(meQuery()).data?.employeeId;
  const payable = person.items.filter((p) => p.canPay);
  const all = payable.length > 0 && payable.every((p) => chosen.includes(p));
  const why = person.items.some((p) => p.canPay) ? null : person.id === myId ? t('Your own expense – someone else has to mark it as paid.') : person.iban === '' ? t('No bank account yet. The administrator adds it.') : null;
  return (
    <View style={styles.person}>
      <Ticket
        first
        last={false}
        onPress={payable.length > 0 ? () => onTick(payable, !all) : undefined}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: all }}
        accessibilityLabel={`${person.name}, ${formatMoney(totalOf(person.items))}`}
        style={styles.row}
      >
        {payable.length > 0 && <Tick checked={all} />}
        <View style={styles.words}>
          <NameAndAmount name={person.name} amount={totalOf(person.items)} />
          {person.iban !== '' && <Text style={type.meta}>{formatIban(person.iban)}</Text>}
          {why && <Text style={type.meta}>{why}</Text>}
        </View>
      </Ticket>
      {person.items.map((p, i) => (
        <Ticket
          key={p.id}
          first={false}
          last={i === person.items.length - 1}
          onPress={p.canPay ? () => onTick([p], !chosen.includes(p)) : undefined}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: chosen.includes(p) }}
          accessibilityLabel={`${p.vendorName}, ${formatMoney(p.amount)}`}
          style={styles.row}
        >
          {p.canPay && <Tick checked={chosen.includes(p)} />}
          <View style={styles.words}>
            <Text style={type.body}>{p.vendorName}</Text>
            <Text style={type.meta}>
              {formatMoney(p.amount)}, {p.expenseDate}
            </Text>
            {/* It came back from the bank: without the reason somebody would send it again and get the same answer */}
            {p.lastRefusal && <Text style={styles.warning}>{t('Not paid: {{reason}}', { reason: p.lastRefusal })}</Text>}
            {p.warnings.map((warning) => (
              <Text key={warning.code} style={styles.warning}>
                {warning.message}
              </Text>
            ))}
          </View>
          <IconButton icon="chevronRight" size={16} label={t('Expense #{{id}}', { id: p.id })} color={colors.muted} onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(p.id), from: 'payments' } })} />
        </Ticket>
      ))}
    </View>
  );
}

/** No question "are you sure": nothing is paid until the order is confirmed in the bank, and the bank shows it once more. */
function Pay({ items }: { items: readonly PaymentItem[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const { toast } = useFeedback();
  const pay = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/payments/orders', { body: { channel: 'Bank', items: items.map((p) => ({ expenseId: p.id, rowVersion: p.rowVersion })) } })),
    onSuccess: async (order) => {
      client.setQueryData(paymentOrderQuery(order.id).queryKey, order);
      router.push({ pathname: '/orders/[id]', params: { id: String(order.id), bank: 'now' } });
      await refreshExpenses(client);
    },
    onError: async (error) => {
      toast(t('No order was made: {{error}}', { error: errorMessage(error) }), 'danger');
      await refreshExpenses(client); // perhaps somebody else was faster
    },
  });
  return <Button title={t('Pay {{total}}', { total: formatMoney(totalOf(items)) })} icon="euro" busy={pay.isPending} onPress={() => pay.mutate()} />;
}

/** Orders that are not finished yet. Their expenses are not in the list below, so without this they would seem lost. */
function OpenOrders({ orders }: { orders: readonly PaymentOrder[] }) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const waitsFor = (order: PaymentOrder) => {
    const state = orderState(order);
    if (state === 'confirm') return t('Confirm it in the bank');
    if (state === 'file') return t('Give the file to the bank');
    if (state === 'someoneElse') return t('{{name}} has to confirm it', { name: order.requestedByName });
    return t('The bank is paying');
  };
  return (
    <>
      <Text style={[type.section, styles.part]} accessibilityRole="header">
        {t('Not finished yet')}
      </Text>
      {orders.map((order, i) => (
        <Ticket key={order.id} first={i === 0} last={i === orders.length - 1} onPress={() => router.push({ pathname: '/orders/[id]', params: { id: String(order.id) } })} accessibilityRole="button" style={styles.row}>
          <Icon name="clock" size={22} color={colors.muted} />
          <View style={styles.words}>
            <NameAndAmount name={waitsFor(order)} amount={order.total} />
            <Text style={type.meta}>{order.number}</Text>
          </View>
        </Ticket>
      ))}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  part: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 10 },
  person: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 2 },
  warning: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: t.colors.warning },
}));
