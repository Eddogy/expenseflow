import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { monthWeeks, moveMonth } from '@/lib/dates';
import { addDays, todayLt } from '@/lib/format';
import { monthTitle, weekdayNames } from '@/lib/labels';
import { makeStyles, useTheme } from '@/theme';

import { Button, IconButton } from './Button';

interface CalendarProps {
  value: string; // yyyy-MM-dd or empty
  min?: string;
  max: string;
  onChoose: (day: string) => void;
}

/** One month with weeks from Monday; most receipts are from today or yesterday, so those have their own buttons. */
export function Calendar({ value, min, max, onChoose }: CalendarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const [month, setMonth] = useState(() => (value || max).slice(0, 7)); // "2026-11"
  const [today] = useState(todayLt);
  const allowed = (day: string) => day <= max && (!min || day >= min);
  const quick = [
    { day: today, label: t('Today') },
    { day: addDays(today, -1), label: t('Yesterday') },
  ].filter((q) => allowed(q.day));

  return (
    <View style={styles.calendar}>
      <View style={styles.bar}>
        <IconButton icon="chevronLeft" label={t('Previous month')} color={colors.textStrong} onPress={() => setMonth(moveMonth(month, -1))} />
        <Text style={styles.month} accessibilityLiveRegion="polite">
          {monthTitle(`${month}-01`)}
        </Text>
        {month < max.slice(0, 7) ? (
          <IconButton icon="chevronRight" label={t('Next month')} color={colors.textStrong} onPress={() => setMonth(moveMonth(month, 1))} />
        ) : (
          <View style={styles.noArrow} />
        )}
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {weekdayNames().map((name) => (
          <Text key={name} style={styles.weekday} maxFontSizeMultiplier={1.3}>
            {name}
          </Text>
        ))}
      </View>
      {monthWeeks(month).map((week) => (
        <View key={week.find((d) => d !== null)} style={styles.week}>
          {week.map((day, i) =>
            day === null ? (
              <View key={i} style={styles.cell} />
            ) : (
              <Pressable
                key={day}
                disabled={!allowed(day)}
                onPress={() => onChoose(day)}
                accessibilityRole="button"
                accessibilityLabel={day}
                accessibilityState={{ selected: day === value, disabled: !allowed(day) }}
                style={styles.cell}
              >
                {({ pressed }) => (
                  <View style={[styles.day, pressed && styles.dayPressed, day === value && styles.dayChosen]}>
                    <Text style={[styles.number, day === today && styles.numberToday, !allowed(day) && styles.numberOff, day === value && styles.numberChosen]} maxFontSizeMultiplier={1.3}>
                      {Number(day.slice(8))}
                    </Text>
                  </View>
                )}
              </Pressable>
            ),
          )}
        </View>
      ))}
      {quick.length > 0 && (
        <View style={styles.quick}>
          {quick.map((q) => (
            <View key={q.day} style={styles.quickOne}>
              <Button title={q.label} variant="second" small onPress={() => onChoose(q.day)} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  calendar: { gap: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -8, marginBottom: 4 },
  month: { fontSize: 17, fontWeight: '600', color: t.colors.textStrong },
  noArrow: { width: 44 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '500', color: t.colors.muted, paddingBottom: 6 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  day: { minWidth: 42, minHeight: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dayPressed: { backgroundColor: t.colors.pressed },
  dayChosen: { backgroundColor: t.colors.primary },
  number: { fontSize: 17, color: t.colors.textStrong, fontVariant: ['tabular-nums'] },
  numberToday: { fontWeight: '700', color: t.colors.accent },
  numberOff: { color: t.colors.borderStrong },
  numberChosen: { fontWeight: '700', color: t.colors.onPrimary },
  quick: { flexDirection: 'row', gap: 10, marginTop: 10 },
  quickOne: { flex: 1 },
}));
