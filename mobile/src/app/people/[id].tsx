// One person: who they are, how they sign in and what they may do.
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { accountsQuery, meQuery, peopleQuery } from '@/api/queries';
import type { Person } from '@/api/types';
import { IconButton } from '@/components/Button';
import { Fact, Facts } from '@/components/Facts';
import { Page } from '@/components/Page';
import { InviteButton, PersonAccount } from '@/components/PersonAccount';
import { StateMessage } from '@/components/StateMessage';
import { formatIban } from '@/lib/format';
import { accountOf, fullName } from '@/lib/people';
import { rightsLabel } from '@/lib/rights';
import { fixed, makeStyles, useTheme } from '@/theme';

export default function PersonScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const people = useQuery(peopleQuery());
  const accounts = useQuery(accountsQuery());
  const me = useQuery(meQuery());
  const person = people.data?.find((p) => p.id === Number(id));
  const edit = () => router.push({ pathname: '/edit-person/[id]', params: { id } });
  return (
    <Page
      title={person ? fullName(person) : t('Person')}
      back={t('People')}
      needs={[people, accounts, me]}
      lead={person && `${person.position}, ${person.department}`}
      actions={person && <IconButton icon="pen" size={21} label={t('Edit')} color={fixed.nightText} onPress={edit} />}
    >
      {person ? <Details person={person} /> : <StateMessage icon="search" title={t('Record not found.')} text={t('It was deleted or does not belong to you.')} />}
    </Page>
  );
}

function Details({ person }: { person: Person }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const accounts = useQuery(accountsQuery()).data ?? [];
  const me = useQuery(meQuery()).data;
  const team = (useQuery(peopleQuery()).data ?? []).filter((p) => p.managerId === person.id && p.isActive).length;
  const account = accountOf(person, accounts);
  return (
    <View style={styles.content}>
      <Facts>
        <Fact first name={t('Email')} value={person.email} />
        {person.phone !== '' && <Fact name={t('Phone')} value={person.phone} />}
        <Fact name={t('Manager')} value={person.managerName ?? t('No manager')} />
        <Fact name="IBAN" value={person.iban === '' ? t('Not entered yet') : formatIban(person.iban)} />
        {person.hireDate && <Fact name={t('Hired')} value={person.hireDate} />}
      </Facts>
      <View style={styles.account}>
        <Text style={type.section} accessibilityRole="header">
          {t('Sign-in and rights')}
        </Text>
        {!person.isActive ? (
          <Text style={type.body}>{t('An inactive person cannot sign in.')}</Text>
        ) : account === undefined ? (
          <>
            <Text style={type.body}>{t('No account yet. With an invitation {{name}} creates a password and can sign in at once.', { name: person.firstName })}</Text>
            <InviteButton person={person} />
          </>
        ) : account.id === me?.userId ? (
          <Text style={type.body}>{t('Your rights: {{rights}}. Another administrator changes them, so that nobody gives rights to themselves.', { rights: rightsLabel(account.roles) })}</Text>
        ) : (
          // key: after saving, the ticks start again from what the server has
          <PersonAccount key={`${account.id} ${account.roles.join()}`} person={person} account={account} team={team} />
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: 16, gap: 18 },
  account: { gap: 14, padding: 16, borderRadius: 12, backgroundColor: t.colors.surface },
}));
