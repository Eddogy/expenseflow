import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { ExpenseListItem } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { lacksDocument } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

import { CategoryIcon } from './CategoryIcon';
import { NameAndAmount } from './NameAndAmount';
import { Ticket } from './Paper';
import { StatusBadge } from './StatusBadge';

interface ExpenseTicketProps {
  expense: ExpenseListItem;
  first: boolean;
  last: boolean;
  onPress: () => void;
}

/** One expense in a list: where and how much, under it when and what is happening with it. */
export function ExpenseTicket({ expense: e, first, last, onPress }: ExpenseTicketProps) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  return (
    <Ticket
      first={first}
      last={last}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('{{vendorName}}, {{amount}}, open the expense', { vendorName: e.vendorName, amount: formatMoney(e.amount) })}
      style={styles.ticket}
    >
      <View style={styles.icon}>
        <CategoryIcon category={e.category} color={colors.muted} size={26} />
      </View>
      <View style={styles.body}>
        <NameAndAmount name={e.vendorName} amount={e.amount} />
        <View style={styles.line}>
          <Text style={[type.meta, styles.date]}>{e.expenseDate}</Text>
          <StatusBadge status={e.status} />
        </View>
        {(e.waitsForAnswer || lacksDocument(e)) && (
          <Text style={styles.warning}>{e.waitsForAnswer ? t('Your manager asks a question') : t('No document')}</Text>
        )}
      </View>
    </Ticket>
  );
}

const useStyles = makeStyles((t) => ({
  ticket: { flexDirection: 'row', gap: 14 },
  icon: { paddingTop: 1 },
  body: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  date: { flexGrow: 1 },
  warning: { fontSize: 14, fontWeight: '600', color: t.colors.warning },
}));
