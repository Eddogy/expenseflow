// The accountant: the whole month as one till receipt, and how much of it each person spent.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { monthReportQuery } from '@/api/queries';
import type { MonthlyReport } from '@/api/types';
import { MonthSwitch } from '@/components/MonthSwitch';
import { NameAndAmount } from '@/components/NameAndAmount';
import { Page } from '@/components/Page';
import { Slip, SlipDash, SlipLine, Stamp, Ticket } from '@/components/Paper';
import { StateMessage } from '@/components/StateMessage';
import { formatAmount } from '@/lib/format';
import { categoryLabel, monthTitle } from '@/lib/labels';
import { byCategory, firstDay, thisMonth } from '@/lib/reports';
import { fixed, fontFiles, makeStyles, useTheme } from '@/theme';

export default function MonthReportScreen() {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const [month, setMonth] = useState(thisMonth);
  const query = useQuery(monthReportQuery(month.year, month.month));
  const report = query.data;
  const people = (report?.departments.flatMap((d) => d.employees.map((e) => ({ ...e, department: d.department }))) ?? []).sort((a, b) => b.amount - a.amount);
  return (
    <Page title={t('Monthly report')} back={t('Home')} needs={[query]} top={<MonthSwitch month={month} onChange={setMonth} />}>
      {report && report.rows.length === 0 && <StateMessage icon="calendar" title={t('Nothing in this month')} text={t('There are no approved or paid expenses. Look at another month.')} />}
      {report && report.rows.length > 0 && (
        <>
          <View style={styles.content}>
            <MonthSlip report={report} isOver={firstDay(month) < firstDay(thisMonth())} />
            <Text style={type.meta}>{t('The PDF, CSV and XML files of the month are on the website.')}</Text>
          </View>
          <Text style={[type.section, styles.part]} accessibilityRole="header">
            {t('By person')}
          </Text>
          {people.map((person, i) => (
            <Ticket key={person.employeeId} first={i === 0} last={i === people.length - 1} accessible>
              <NameAndAmount name={person.employeeName} amount={person.amount} />
              <Text style={type.meta}>
                {person.department}, {t('{{count}} expenses', { count: person.expenseCount })}
              </Text>
            </Ticket>
          ))}
        </>
      )}
    </Page>
  );
}

function MonthSlip({ report, isOver }: { report: MonthlyReport; isOver: boolean }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Slip>
      <Text style={styles.shop}>{monthTitle(firstDay(report))}</Text>
      <Text style={styles.center}>{t('{{count}} expenses', { count: report.rows.length })}</Text>
      <SlipDash />
      {byCategory(report.rows).map((c) => (
        <SlipLine key={c.category} left={categoryLabel(c.category)} right={formatAmount(c.amount)} />
      ))}
      <SlipDash />
      <SlipLine left={t('Excl. VAT')} right={formatAmount(report.totalAmount - report.totalVat)} />
      <SlipLine left={t('VAT')} right={formatAmount(report.totalVat)} />
      <SlipLine left={t('Reclaimable VAT')} right={formatAmount(report.totalDeductibleVat)} />
      {report.totalLostVat > 0 && <SlipLine left={t('Lost VAT')} right={formatAmount(report.totalLostVat)} />}
      <SlipDash />
      <SlipLine left={`${t('Total')} EUR`} right={formatAmount(report.totalAmount)} total />
      {report.totalCompanyCard > 0 && <SlipLine left={t("Company's bank card")} right={formatAmount(report.totalCompanyCard)} />}
      {!isOver && <Stamp text={t('Month not over')} color={fixed.slipGreen} style={styles.stamp} />}
    </Slip>
  );
}

const useStyles = makeStyles(() => ({
  content: { padding: 16, gap: 14 },
  part: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  shop: { fontFamily: fontFiles.monoBold, fontSize: 15, lineHeight: 21, textAlign: 'center', color: fixed.slipInk },
  center: { fontFamily: fontFiles.mono, fontSize: 13, lineHeight: 20, textAlign: 'center', color: fixed.slipInk },
  stamp: { alignSelf: 'center', marginTop: 14, marginBottom: 6 },
}));
