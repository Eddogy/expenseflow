import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { formatMoney } from '@/lib/format';
import { useWaitingExpenses } from '@/offline/useOutbox';
import { fontFiles, makeStyles, useTheme } from '@/theme';

import { Icon } from './Icon';
import { Ticket } from './Paper';

/** Expenses that are still only on this phone. They stand above the others, so nobody thinks that they are lost. */
export function WaitingExpenses() {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const waiting = useWaitingExpenses();
  if (waiting.length === 0) return null;
  return (
    <View>
      <Text style={[type.section, styles.title]} accessibilityRole="header">
        {t('Not sent yet')}
      </Text>
      {waiting.map((e, i) => (
        <Ticket
          key={e.key}
          first={i === 0}
          last={i === waiting.length - 1}
          accessibilityRole="button"
          onPress={() => router.push(e.createdId === null ? { pathname: '/new-expense', params: { waiting: e.key } } : { pathname: '/expenses/[id]', params: { id: String(e.createdId) } })}
          style={styles.ticket}
        >
          <Icon name={e.problem ? 'alert' : 'offline'} size={25} color={e.problem ? colors.danger : colors.muted} />
          <View style={styles.words}>
            <View style={styles.line}>
              <Text style={styles.vendor} numberOfLines={2}>
                {e.vendorName}
              </Text>
              <Text style={styles.amount}>{formatMoney(e.request.amount)}</Text>
            </View>
            <Text style={[type.meta, e.problem ? styles.problem : undefined]} numberOfLines={3}>
              {e.problem ?? (e.createdId === null ? t('Waits for the connection') : t('The photo waits for the connection'))}
            </Text>
          </View>
        </Ticket>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  title: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 10 },
  ticket: { flexDirection: 'row', gap: 14 },
  words: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  vendor: { flexShrink: 1, flexGrow: 1, flexBasis: 130, fontSize: 16, fontWeight: '600', lineHeight: 22, color: t.colors.textStrong },
  amount: { fontFamily: fontFiles.mono, fontSize: 16, lineHeight: 22, color: t.colors.textStrong },
  problem: { color: t.colors.danger },
}));
