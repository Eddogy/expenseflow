// The administrator: everyone who works here. New accounts stand first, because those people cannot do anything yet.
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { accountsQuery, peopleQuery } from '@/api/queries';
import type { Account, Person } from '@/api/types';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Page } from '@/components/Page';
import { Ticket } from '@/components/Paper';
import { SearchBox } from '@/components/SearchBox';
import { StateMessage } from '@/components/StateMessage';
import { accountOf, fullName, isWaiting, personOf } from '@/lib/people';
import { rightsLabel } from '@/lib/rights';
import { makeStyles, useTheme } from '@/theme';

/** Without the marks over letters and without capitals: "egle" finds "Eglė". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default function PeopleScreen() {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const people = useQuery(peopleQuery());
  const accounts = useQuery(accountsQuery());
  const [search, setSearch] = useState('');

  const all = people.data ?? [];
  const words = plain(search.trim());
  const shown = all.filter((p) => plain(`${fullName(p)} ${p.email} ${p.position} ${p.department}`).includes(words));
  const waiting = words === '' ? (accounts.data ?? []).filter(isWaiting) : [];

  /** The person exists already, or the account came first and the person has to be written down. */
  function open(account: Account) {
    const person = personOf(account, all);
    if (person) router.push({ pathname: '/people/[id]', params: { id: String(person.id) } });
    else router.push({ pathname: '/people/new', params: { email: account.email } });
  }

  return (
    <Page
      title={t('People')}
      back={t('Home')}
      needs={[people, accounts]}
      top={
        <View style={styles.search}>
          <SearchBox value={search} onChange={setSearch} label={t('Search people')} placeholder={t('Name, email or position')} />
        </View>
      }
      bar={<Button title={t('New person')} icon="plus" variant="second" onPress={() => router.push('/people/new')} />}
    >
      {waiting.length > 0 && (
        <>
          <Text style={[type.section, styles.part]} accessibilityRole="header">
            {t('New accounts')}
          </Text>
          {waiting.map((account, i) => (
            <Ticket key={account.id} first={i === 0} last={i === waiting.length - 1} onPress={() => open(account)} accessibilityRole="button" style={styles.row}>
              <View style={styles.words}>
                <Text style={type.strong}>{account.email}</Text>
                <Text style={styles.warning}>{t('Waiting for activation')}</Text>
              </View>
              <Icon name="chevronRight" size={16} color={colors.muted} />
            </Ticket>
          ))}
        </>
      )}
      <Text style={[type.section, styles.part]} accessibilityRole="header">
        {t('{{count}} people', { count: shown.length })}
      </Text>
      {shown.length === 0 && <StateMessage icon="search" title={t('Nothing found.')} text={t('Try another word.')} />}
      {shown.map((person, i) => (
        <Ticket
          key={person.id}
          first={i === 0}
          last={i === shown.length - 1}
          onPress={() => router.push({ pathname: '/people/[id]', params: { id: String(person.id) } })}
          accessibilityRole="button"
          style={styles.row}
        >
          <View style={styles.words}>
            <Text style={type.strong}>{fullName(person)}</Text>
            <Text style={type.meta}>{person.position}</Text>
            <State person={person} account={accountOf(person, accounts.data ?? [])} />
          </View>
          <Icon name="chevronRight" size={16} color={colors.muted} />
        </Ticket>
      ))}
    </Page>
  );
}

/** Only what is not ordinary: a special right, or why this person cannot sign in. */
function State({ person, account }: { person: Person; account: Account | undefined }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  if (!person.isActive) return <Text style={type.meta}>{t('Does not work here any more')}</Text>;
  if (account === undefined) return <Text style={styles.warning}>{t('Not invited yet')}</Text>;
  if (isWaiting(account)) return <Text style={styles.warning}>{t('Waiting for activation')}</Text>;
  if (!account.hasJoined) return <Text style={styles.warning}>{t('Invited, has not joined yet')}</Text>;
  return account.roles.some((role) => role !== 'Employee') ? <Text style={styles.rights}>{rightsLabel(account.roles)}</Text> : null;
}

const useStyles = makeStyles((t) => ({
  search: { marginTop: 12, marginBottom: 6 },
  part: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 1 },
  rights: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.colors.link },
  warning: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: t.colors.warning },
}));
