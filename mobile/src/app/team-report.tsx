// The manager: what each person of the team spent in a month, and what has happened with it.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { teamReportQuery } from '@/api/queries';
import { MonthSwitch } from '@/components/MonthSwitch';
import { NameAndAmount } from '@/components/NameAndAmount';
import { Page } from '@/components/Page';
import { Ticket } from '@/components/Paper';
import { StateMessage } from '@/components/StateMessage';
import { formatMoney } from '@/lib/format';
import { teamOf, thisMonth, type TeamMember } from '@/lib/reports';
import { fixed, makeStyles, useTheme } from '@/theme';

export default function TeamReportScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const [month, setMonth] = useState(thisMonth);
  const report = useQuery(teamReportQuery(month.year));
  const team = report.data ? teamOf(report.data, month.month) : [];
  const total = team.reduce((cents, person) => cents + Math.round(person.total * 100), 0) / 100;

  /** Only what there is: "Paid €120.00, 2 wait for you". */
  const where = (person: TeamMember) =>
    [
      person.paid > 0 && t('Paid {{sum}}', { sum: formatMoney(person.paid) }),
      person.approved > 0 && t('To be paid {{sum}}', { sum: formatMoney(person.approved) }),
      person.waiting > 0 && t('{{count}} expenses wait for you', { count: person.waiting }),
      person.returned > 0 && t('Sent back: {{number}}', { number: person.returned }),
    ].filter((words) => words !== false);

  return (
    <Page
      title={t('Team report')}
      back={t('Home')}
      needs={[report]}
      top={
        <>
          <MonthSwitch month={month} onChange={setMonth} />
          <Text style={styles.total} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit numberOfLines={1}>
            {formatMoney(total)}
          </Text>
        </>
      }
    >
      {team.length === 0 && <StateMessage icon="calendar" title={t('Nothing in this month')} text={t('Your team handed in no expenses. Look at another month.')} />}
      <View style={styles.list}>
        {team.map((person, i) => (
          <Ticket key={person.id} first={i === 0} last={i === team.length - 1} style={styles.person} accessible>
            <NameAndAmount name={person.name} amount={person.total} />
            {where(person).map((words) => (
              <Text key={words} style={type.meta}>
                {words}
              </Text>
            ))}
          </Ticket>
        ))}
      </View>
    </Page>
  );
}

const useStyles = makeStyles(() => ({
  total: { fontSize: 40, fontWeight: '700', letterSpacing: -1.2, lineHeight: 50, textAlign: 'center', color: fixed.white, fontVariant: ['tabular-nums'] },
  list: { marginTop: 16 },
  person: { gap: 2 },
}));
