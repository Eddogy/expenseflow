import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { api, unwrap } from '@/api/client';
import { ApiError, errorMessage } from '@/api/errors';
import { refreshPeople } from '@/api/queries';
import type { Account, Person } from '@/api/types';
import { todayLt } from '@/lib/format';
import { fullName, wouldMakeCircle } from '@/lib/people';
import { checkEmail, checkIban, checkLength, checkPhone, personFormFrom, toPersonRequest, type PersonFormValues } from '@/lib/personForm';

import { useFeedback } from './Feedback';
import { CheckField, DateField, FormSheet, SelectField, TextField } from './FormFields';
import { FormFrame } from './FormFrame';
import { PageHeader, useGoBack } from './PageHeader';

const fieldNames = ['firstName', 'lastName', 'email', 'phone', 'position', 'department', 'iban', 'hireDate', 'managerId'] as const;

interface PersonFormProps {
  person?: Person;
  /** The email of a new account that has no person yet, so that it is not typed again. */
  email?: string;
  people: readonly Person[];
  accounts: readonly Account[];
}

export function PersonForm({ person, email, people, accounts }: PersonFormProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const goBack = useGoBack();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false); // stays true after success: the screen is already leaving
  const { control, handleSubmit, setError, formState } = useForm<PersonFormValues>({ defaultValues: personFormFrom(person, email) });

  // The account is linked by the email, so it can no longer change
  const emailLocked = person?.hasAccount === true;
  const team = person ? people.filter((p) => p.managerId === person.id && p.isActive).length : 0;
  const projects = person?.activeProjectCount ?? 0;

  // Active people with the right of a manager, except the person and everybody below them. The present manager always stays in the list
  const canManage = new Set(accounts.filter((a) => a.roles.includes('Manager')).map((a) => a.employeeId));
  const managers = people.filter(
    (m) => m.id === person?.managerId || (m.isActive && canManage.has(m.id) && m.id !== person?.id && (!person || !wouldMakeCircle(people, person.id, m.id))),
  );

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    setSending(true);
    try {
      const body = toPersonRequest(values);
      const saved = await unwrap(person ? api.PUT('/api/v1/employees/{id}', { params: { path: { id: person.id } }, body }) : api.POST('/api/v1/employees', { body }));
      await refreshPeople(client);
      toast(person ? t('Changes saved.') : t('{{name}} is added. Now send an invitation.', { name: saved.firstName }));
      if (person) goBack();
      else router.replace({ pathname: '/people/[id]', params: { id: String(saved.id) } });
    } catch (e) {
      setSending(false);
      const errors = e instanceof ApiError ? e.fieldErrors : {};
      const own = fieldNames.filter((name) => errors[name]);
      own.forEach((name) => setError(name, { type: 'server', message: errors[name]?.join(' ') }));
      if (own.length === 0) setFormError(errorMessage(e));
    }
  });

  const name = (what: string) => ({ validate: checkLength(what, 50) });
  return (
    <FormFrame
      top={<PageHeader title={person ? t('Edit person') : t('New person')} back={person ? fullName(person) : t('People')} />}
      error={formError}
      marked={Object.keys(formState.errors).length > 0}
      attempts={formState.submitCount}
      changed={formState.isDirty}
      submitTitle={t('Save')}
      busy={sending}
      onSubmit={() => void submit()}
    >
      <FormSheet title={t('Who it is')}>
        <TextField control={control} name="firstName" label={t('First name')} required rules={name(t('First name'))} />
        <TextField control={control} name="lastName" label={t('Last name')} required rules={name(t('Last name'))} />
        <TextField
          control={control}
          name="email"
          label={t('Email')}
          required
          rules={{ validate: checkEmail }}
          hint={emailLocked ? t('This person already has an account, so the email cannot be changed.') : t('The person signs in with it. After saving you can send an invitation.')}
          input={{ keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, editable: !emailLocked }}
        />
        <TextField control={control} name="phone" label={t('Phone')} rules={{ validate: checkPhone }} hint={t('For example +37061234567')} input={{ keyboardType: 'phone-pad' }} />
      </FormSheet>
      <FormSheet title={t('Work')}>
        <TextField control={control} name="position" label={t('Position')} required rules={{ validate: checkLength(t('Position'), 60) }} />
        <TextField control={control} name="department" label={t('Department')} required rules={{ validate: checkLength(t('Department'), 60) }} />
        <SelectField
          control={control}
          name="managerId"
          label={t('Manager')}
          hint={t('Approves the expenses of this person.')}
          options={[{ value: '', label: t('No manager') }, ...managers.map((m) => ({ value: String(m.id), label: fullName(m), note: m.position }))]}
        />
        <DateField control={control} name="hireDate" label={t('Hired')} max={today} />
        <TextField
          control={control}
          name="iban"
          label="IBAN"
          rules={{ validate: checkIban }}
          hint={t('Bank account for reimbursements: LT and 18 digits. Needed before the first payment.')}
          input={{ autoCapitalize: 'characters', autoCorrect: false }}
        />
        <CheckField
          control={control}
          name="isActive"
          label={t('Works here')}
          hint={t('Without this tick the person can neither sign in nor submit expenses.')}
          rules={{
            validate: (active) =>
              active === true ||
              (team === 0 && projects === 0) ||
              t('Cannot be deactivated: this person is a manager (active team members: {{team}}, projects: {{projects}}). First assign another manager.', { team, projects }),
          }}
        />
      </FormSheet>
    </FormFrame>
  );
}
