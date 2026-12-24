import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { PerDiem } from '@/api/types';
import { formatMoney, formatPercent } from '@/lib/format';
import { shortTime } from '@/lib/time';
import { fixed, fontFiles, makeStyles } from '@/theme';

import { Slip, SlipDash, SlipLine } from './Paper';

/** The calculation of a per diem, printed line by line so that anybody can check it by hand. It takes the place of the receipt. */
export function PerDiemSlip({ trip, children }: { trip: PerDiem; children?: ReactNode }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Slip>
      <Text style={styles.title}>{t('Per diem').toUpperCase()}</Text>
      <Text style={[styles.text, styles.center]}>{trip.countryName}</Text>
      <SlipDash />
      <SlipLine left={t('Departure')} right={`${trip.from} ${shortTime(trip.leftAt)}`} />
      <SlipLine left={t('Return')} right={`${trip.to} ${shortTime(trip.backAt)}`} />
      <SlipDash />
      {trip.percent < 100 && (
        <Text style={styles.text}>{t('The company pays {{percent}} of the official {{rate}}', { percent: formatPercent(trip.percent), rate: formatMoney(trip.officialRate) })}</Text>
      )}
      {trip.lines.map((line) => (
        <View key={String(line.isShort)}>
          <SlipLine
            left={`${line.isShort ? t('{{count}} short days', { count: line.days }) : t('{{count}} full days', { count: line.days })} × ${formatMoney(line.perDay)}`}
            right={formatMoney(line.amount)}
          />
          {line.isShort && <Text style={styles.note}>{t('under 4 hours, so 20% of the day')}</Text>}
        </View>
      ))}
      <SlipDash />
      <SlipLine left={t('Total')} right={formatMoney(trip.total)} total />
      {children}
    </Slip>
  );
}

const useStyles = makeStyles(() => ({
  title: { fontFamily: fontFiles.monoBold, fontSize: 16, lineHeight: 23, textAlign: 'center', color: fixed.slipInk },
  text: { fontFamily: fontFiles.mono, fontSize: 13, lineHeight: 20, color: fixed.slipInk },
  center: { textAlign: 'center' },
  note: { fontFamily: fontFiles.mono, fontSize: 12, lineHeight: 17, color: '#51635a' },
}));
