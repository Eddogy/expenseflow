import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { Dashboard, ExpenseListItem } from '@/api/types';
import { formatAmount, formatMoney } from '@/lib/format';
import { fixed, fontFiles, makeStyles } from '@/theme';

import { Icon } from './Icon';
import { Slip, SlipDash, SlipLine, Stamp } from './Paper';
import { Sheet } from './Sheet';

type Item = Dashboard['attention'][number];

interface ToFixProps {
  attention: readonly Item[];
  items: readonly ExpenseListItem[];
}

/** "Kelio degalai, UAB" → "Kelio degalai": a receipt has no room for the legal form. */
const shortShop = (name: string) => name.replace(/,\s*\S{2,4}$/, '');

/** Expenses that came back or have a question: nothing moves until the person answers. Only the first one is a receipt. */
export function ToFix({ attention, items }: ToFixProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const router = useRouter();
  const [listed, setListed] = useState(false);
  const mine = attention.filter((item) => item.key.startsWith('f')); // the others are the work of a manager or an accountant
  const first = mine[0];
  if (!first) return null;

  const rest = mine.slice(1);
  const expense = items.find((e) => `f${e.id}` === first.key);
  const open = (item: Item) => router.push({ pathname: '/expenses/[id]', params: { id: item.key.slice(1) } });
  const asks = expense?.waitsForAnswer ?? false;
  const stamp = asks ? t('Question') : expense?.receiptCount === 0 && expense.status === 'Submitted' ? t('No document') : t('Correct');
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => open(first)}
        accessibilityRole="button"
        accessibilityLabel={`${first.text}. ${first.note}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Slip style={styles.slip}>
          <Text style={styles.shop} numberOfLines={2} maxFontSizeMultiplier={1.1}>
            {shortShop(first.text).toUpperCase()}
          </Text>
          <SlipDash />
          {first.amount !== null && <SlipLine left="EUR" right={formatAmount(first.amount)} total grow={1} />}
          <Stamp text={stamp} color={fixed.slipRed} small style={styles.stamp} />
        </Slip>
        <View style={styles.words}>
          <Text style={styles.note} numberOfLines={5}>
            {first.note}
          </Text>
          <View style={styles.go}>
            <Text style={styles.goText}>{asks ? t('Answer the question') : t('Correct it')}</Text>
            <Icon name="arrowRight" size={17} color={fixed.mint} />
          </View>
        </View>
      </Pressable>
      {rest[0] && (
        <Text style={styles.more} onPress={() => (rest.length === 1 && rest[0] ? open(rest[0]) : setListed(true))} accessibilityRole="link">
          {t('And {{count}} more expenses wait for you', { count: rest.length })}
        </Text>
      )}
      <Sheet open={listed} onClose={() => setListed(false)} title={t('Waiting for you')}>
        <View>
          {rest.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => {
                setListed(false);
                open(item);
              }}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            >
              <View style={styles.itemTop}>
                <Text style={styles.itemName}>{item.text}</Text>
                {item.amount !== null && <Text style={styles.itemAmount}>{formatMoney(item.amount)}</Text>}
              </View>
              <Text style={styles.itemNote}>{item.note}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { marginTop: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  pressed: { opacity: 0.85 },
  slip: { width: 148, transform: [{ rotate: '-4deg' }] },
  shop: { fontFamily: fontFiles.monoBold, fontSize: 13, lineHeight: 18, textAlign: 'center', color: fixed.slipInk },
  stamp: { alignSelf: 'center', marginTop: 6 },
  words: { flex: 1, gap: 8 },
  note: { fontSize: 16, lineHeight: 23, color: fixed.white },
  go: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  goText: { fontSize: 16, fontWeight: '700', color: fixed.mint },
  more: { fontSize: 15, lineHeight: 22, color: fixed.nightText, textDecorationLine: 'underline' },
  item: { gap: 3, paddingVertical: 13, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  itemPressed: { backgroundColor: t.colors.pressed },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  itemName: { flex: 1, fontSize: 16, fontWeight: '600', color: t.colors.textStrong },
  itemAmount: { fontFamily: fontFiles.mono, fontSize: 15, color: t.colors.textStrong },
  itemNote: { fontSize: 15, lineHeight: 21, color: t.colors.muted },
}));
