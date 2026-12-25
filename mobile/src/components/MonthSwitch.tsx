import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { monthTitle } from '@/lib/labels';
import { firstDay, monthsAway, thisMonth, type Month } from '@/lib/reports';
import { fixed, makeStyles } from '@/theme';

import { IconButton } from './Button';

/** One month back or forward. There is nothing to see in the months that have not come yet. */
export function MonthSwitch({ month, onChange }: { month: Month; onChange: (month: Month) => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const isLast = firstDay(month) >= firstDay(thisMonth());
  return (
    <View style={styles.row}>
      <IconButton icon="chevronLeft" size={20} label={t('Previous month')} color={fixed.nightText} onPress={() => onChange(monthsAway(month, -1))} />
      <Text style={styles.month} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4}>
        {monthTitle(firstDay(month))}
      </Text>
      {isLast ? <View style={styles.empty} /> : <IconButton icon="chevronRight" size={20} label={t('Next month')} color={fixed.nightText} onPress={() => onChange(monthsAway(month, 1))} />}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginHorizontal: -10 },
  month: { flexShrink: 1, fontSize: 19, fontWeight: '600', lineHeight: 26, textAlign: 'center', color: fixed.white },
  empty: { width: 44 },
}));
