import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { Dashboard } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Ticket } from './Paper';

interface Job {
  icon: IconName;
  title: string;
  note?: string;
  count?: number;
  to: Href;
}

/** What else this person does besides handing in their own expenses. An ordinary employee has nothing here. */
export function Work({ dashboard }: { dashboard: Dashboard }) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { manager, accountant, admin, counts } = dashboard;

  const jobs: Job[] = [];
  if (manager) {
    const count = counts.approvals;
    jobs.push({ icon: 'tick', title: t('Approvals'), note: count > 0 ? t('{{count}} expenses wait for you', { count }) : t('Nothing to approve now'), count, to: '/approvals' });
  }
  // The director is not an accountant, but pays the accountant's own expenses
  if (accountant || counts.payments > 0) {
    const [count, sum] = [counts.payments, accountant?.awaitingAmount ?? 0];
    const note = count === 0 ? t('Nothing to pay now') : sum > 0 ? t('{{total}} to pay out', { total: formatMoney(sum) }) : t('{{count}} payments wait for you', { count });
    jobs.push({ icon: 'euro', title: t('Payments'), note, count, to: '/payments' });
  }
  if (manager) jobs.push({ icon: 'calendar', title: t('Team report'), to: '/team-report' });
  if (accountant) jobs.push({ icon: 'calendar', title: t('Monthly report'), to: '/month-report' });
  if (admin) {
    const { pendingAccounts, notJoined, activeEmployees } = admin;
    const note =
      pendingAccounts > 0
        ? t('{{count}} new accounts to activate', { count: pendingAccounts })
        : notJoined > 0
          ? t('{{count}} people have not joined yet', { count: notJoined })
          : t('{{count}} people', { count: activeEmployees });
    jobs.push({ icon: 'user', title: t('People'), note, count: pendingAccounts, to: '/people' });
    jobs.push({ icon: 'clock', title: t('Audit log'), to: '/audit' });
  }
  if (jobs.length === 0) return null;

  return (
    <View>
      <Text style={[type.section, styles.title]} accessibilityRole="header">
        {t('Your work')}
      </Text>
      {jobs.map((job, i) => (
        <Ticket key={job.title} first={i === 0} last={i === jobs.length - 1} onPress={() => router.push(job.to)} accessibilityRole="button" style={styles.job}>
          <Icon name={job.icon} size={24} color={colors.accent} />
          <View style={styles.words}>
            <Text style={type.strong}>{job.title}</Text>
            {job.note && <Text style={type.meta}>{job.note}</Text>}
          </View>
          {job.count ? <Text style={styles.count}>{job.count}</Text> : null}
          <Icon name="chevronRight" size={16} color={colors.muted} />
        </Ticket>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  title: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 10 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  words: { flex: 1, gap: 1 },
  count: { minWidth: 28, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 14, overflow: 'hidden', textAlign: 'center', fontSize: 15, fontWeight: '700', color: t.colors.link, backgroundColor: t.colors.picked },
}));
