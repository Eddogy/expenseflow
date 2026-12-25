import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, Text, View } from 'react-native';

import { api, ensureOk, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { refreshPeople } from '@/api/queries';
import { serverAddress } from '@/api/serverAddress';
import type { Account, Person } from '@/api/types';
import { isDemonstration } from '@/demo/server';
import { fullName, isWaiting, oneTimeLink } from '@/lib/people';
import { rightsOf, roleLabel, rolesFor, sameRights, type Extra, type Rights } from '@/lib/rights';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Notice } from './Notice';
import { Sheet } from './Sheet';
import { Tick } from './Tick';

/** How this person signs in and what they may do. The server checks every rule again. */
export function PersonAccount({ person, account, team }: { person: Person; account: Account; team: number }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const client = useQueryClient();
  const { toast } = useFeedback();
  const saved = rightsOf(account.roles);
  const [rights, setRights] = useState<Rights>(saved);
  const waiting = isWaiting(account);

  const save = useMutation({
    mutationFn: async () => {
      const params = { path: { id: account.id } };
      // A new account is first linked with the person: the server gives no rights to an account of nobody
      if (account.employeeId === null) await ensureOk(api.PUT('/api/v1/admin/users/{id}/employee', { params, body: { employeeId: person.id } }));
      await ensureOk(api.PUT('/api/v1/admin/users/{id}/roles', { params, body: { roles: rolesFor(rights) } }));
    },
    onSuccess: async () => {
      toast(waiting ? t('{{name}} can sign in now.', { name: person.firstName }) : t('Rights saved. They start to work within a minute.'));
      await refreshPeople(client);
    },
  });

  return (
    <>
      {/* No mail server, so nothing has proved yet that the email belongs to whoever typed it */}
      {waiting && <Text style={type.body}>{t('A new account is waiting. Ask the person whether they really registered, then choose the rights and activate it.')}</Text>}
      {!account.hasJoined && <Text style={type.body}>{t('Invited, but has not created a password yet. If the link is lost, create a new one.')}</Text>}
      {account.isLockedOut && <Text style={type.body}>{t('Locked for a short time after several wrong passwords.')}</Text>}
      <RightsFields value={rights} onChange={setRights} team={saved.manager ? team : 0} />
      {save.isError && <Notice text={errorMessage(save.error)} />}
      {(waiting || !sameRights(rights, saved)) && <Button title={waiting ? t('Activate') : t('Save the rights')} busy={save.isPending} onPress={() => save.mutate()} />}
      {!account.hasJoined ? <InviteButton person={person} /> : !waiting && <NewPasswordButton account={account} person={person} />}
    </>
  );
}

/** Each right says in one sentence what it opens. */
function RightsFields({ value, onChange, team }: { value: Rights; onChange: (rights: Rights) => void; team: number }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const extras: readonly { right: Exclude<Extra, ''>; text: string }[] = [
    { right: 'Accountant', text: t('Pays expenses, prepares reports, looks after vendors and projects.') },
    { right: 'Administrator', text: t('Looks after people, their rights and the audit log.') },
  ];
  return (
    <>
      <Text style={type.body}>{t('Everyone submits their own expenses. Tick what else this person does.')}</Text>
      <Right
        name={roleLabel('Manager')}
        checked={value.manager}
        // Without a manager nobody would approve the expenses of the team
        disabled={team > 0}
        text={team > 0 ? t('Has a team of {{count}}. To take this right away, first give the team another manager.', { count: team }) : t('Approves the expenses of their team: the people who have them chosen as their manager.')}
        onChange={(manager) => onChange({ ...value, manager })}
      />
      {extras.map(({ right, text }) => {
        // Whoever hands out rights must not also pay out money
        const taken = value.extra !== '' && value.extra !== right;
        return (
          <Right
            key={right}
            name={roleLabel(right)}
            checked={value.extra === right}
            disabled={taken}
            text={taken ? t('One person cannot be both an accountant and an administrator.') : text}
            onChange={(on) => onChange({ ...value, extra: on ? right : '' })}
          />
        );
      })}
    </>
  );
}

function Right({ name, text, checked, disabled, onChange }: { name: string; text: string; checked: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  const { type } = useTheme();
  const styles = useStyles();
  return (
    <Pressable onPress={() => onChange(!checked)} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} accessibilityLabel={name} accessibilityHint={text} style={[styles.right, disabled && styles.disabled]}>
      <Tick checked={checked} />
      <View style={styles.words}>
        <Text style={type.strong}>{name}</Text>
        <Text style={type.meta}>{text}</Text>
      </View>
    </Pressable>
  );
}

/** An invitation for a person who has no password yet. */
export function InviteButton({ person }: { person: Person }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { toast } = useFeedback();
  const [link, setLink] = useState<string | null>(null);
  const invite = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/employees/invitations', { body: { employeeIds: [person.id] } })),
    onSuccess: ([invitation]) => setLink(invitation ? oneTimeLink(serverAddress(), 'welcome', invitation) : null),
    onError: (error) => toast(t('Could not create the link: {{error}}', { error: errorMessage(error) }), 'danger'),
  });
  return (
    <>
      <Button title={t('Create an invitation')} variant="second" busy={invite.isPending} onPress={() => invite.mutate()} />
      <LinkSheet
        title={t('Invitation')}
        text={t('Send this link to {{person}}. It works once, for 14 days. A new invitation cancels this one.', { person: fullName(person) })}
        link={link}
        onClose={() => {
          setLink(null);
          void refreshPeople(client); // only now: the new data would take this button away together with the open sheet
        }}
      />
    </>
  );
}

function NewPasswordButton({ account, person }: { account: Account; person: Person }) {
  const { t } = useTranslation();
  const { toast, confirm } = useFeedback();
  const [link, setLink] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/admin/users/{id}/password-reset', { params: { path: { id: account.id } } })),
    onSuccess: (key) => setLink(oneTimeLink(serverAddress(), 'reset-password', key)),
    onError: (error) => toast(t('Could not create the link: {{error}}', { error: errorMessage(error) }), 'danger'),
  });
  async function ask() {
    const ok = await confirm({
      title: t('New password'),
      text: t('Create a password link? The account "{{person}}" is signed out on all devices. You will not see the new password.', { person: fullName(person) }),
      confirmLabel: t('Create the link'),
    });
    if (ok) create.mutate();
  }
  return (
    <>
      <Button title={t('New password')} variant="quiet" busy={create.isPending} onPress={() => void ask()} />
      <LinkSheet
        title={t('One-time link')}
        text={t('{{person}} sets a new password with it. It works once, within 24 hours. After you close this window it is not shown again.', { person: fullName(person) })}
        link={link}
        onClose={() => setLink(null)}
      />
    </>
  );
}

/** There is no mail server: the administrator sends the link the way they talk to this person. */
function LinkSheet({ title, text, link, onClose }: { title: string; text: string; link: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  return (
    <Sheet open={link !== null} onClose={onClose} title={title}>
      <Text style={type.body}>{text}</Text>
      {isDemonstration(serverAddress()) && <Text style={type.meta}>{t('This company is made up and lives only in your phone, so its link opens nothing.')}</Text>}
      <Button title={t('Send the link')} onPress={() => link !== null && void Share.share({ message: link })} />
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  right: { flexDirection: 'row', gap: 12, paddingVertical: 2 },
  disabled: { opacity: 0.6 },
  words: { flex: 1, gap: 2 },
}));
