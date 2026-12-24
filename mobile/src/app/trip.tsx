// A per diem: the person says where and when, the server works out the amount by the official rates, and it is printed on a slip.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { ApiError, errorMessage } from '@/api/errors';
import { expenseQuery, perDiemQuery, refreshExpenses, tripFormQuery } from '@/api/queries';
import type { ExpenseDetails, PerDiem, TripFormLookups } from '@/api/types';
import { ExpenseFailed } from '@/components/ExpenseFailed';
import { useFeedback } from '@/components/Feedback';
import { DateField, FormSheet, SelectField, TextField } from '@/components/FormFields';
import { FormFrame } from '@/components/FormFrame';
import { FormScreen } from '@/components/FormScreen';
import { Notice } from '@/components/Notice';
import { PageHeader, useGoBack } from '@/components/PageHeader';
import { PerDiemSlip } from '@/components/PerDiemSlip';
import { StateMessage } from '@/components/StateMessage';
import { lastRejection } from '@/lib/expenseHistory';
import { formatMoney, todayLt, validateExpenseDate } from '@/lib/format';
import { parseTime } from '@/lib/time';
import { emptyTripForm, endsAfterStart, toTripRequest, tripDates, tripFormFrom, type TripFormValues } from '@/lib/tripForm';
import { fixed, makeStyles, useTheme } from '@/theme';

const fieldNames = ['countryCode', 'from', 'leftAt', 'to', 'backAt', 'projectId', 'purpose'] as const;

export default function TripScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>(); // only when correcting
  const lookups = useQuery(tripFormQuery());
  const expense = useQuery({ ...expenseQuery(Number(id)), enabled: id !== undefined });
  const title = id === undefined ? t('Per diem') : t('Edit expense #{{id}}', { id });
  const back = id === undefined ? t('My expenses') : t('Expense #{{id}}', { id });

  const ready = lookups.data && (id === undefined || expense.data);
  if (ready && lookups.data && (!expense.data || (expense.data.trip && expense.data.permissions.canEdit))) {
    return <TripForm title={title} back={back} lookups={lookups.data} expense={expense.data} trip={expense.data?.trip ?? null} />;
  }
  const failed = ready ? null : (lookups.error ?? expense.error);
  return (
    <FormScreen title={title} back={back}>
      {failed ? (
        <ExpenseFailed error={failed} onRetry={() => void Promise.all([lookups.refetch(), id !== undefined && expense.refetch()])} />
      ) : (
        ready && <StateMessage icon="lock" title={t('It can no longer be edited')} text={t('This expense is already approved or paid.')} />
      )}
    </FormScreen>
  );
}

interface TripFormProps {
  title: string;
  back: string;
  lookups: TripFormLookups;
  expense: ExpenseDetails | undefined;
  trip: PerDiem | null;
}

function TripForm({ title, back, lookups, expense, trip }: TripFormProps) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const client = useQueryClient();
  const goBack = useGoBack();
  const { toast } = useFeedback();
  const [today] = useState(todayLt);
  const [rowVersion] = useState(expense?.rowVersion ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false); // stays true after success: the screen is already leaving
  const { control, handleSubmit, setError, formState } = useForm<TripFormValues>({
    defaultValues: expense && trip ? tripFormFrom(trip, expense.projectId, expense.description) : emptyTripForm,
  });

  const [countryCode, from, leftAt, to, backAt] = useWatch({ control, name: ['countryCode', 'from', 'leftAt', 'to', 'backAt'] });
  const dates = tripDates({ countryCode, from, leftAt, to, backAt });
  const answer = useQuery({ ...perDiemQuery(dates), placeholderData: keepPreviousData });
  const outsideRates = dates !== null && (dates.from < lookups.ratesFrom || dates.to > lookups.ratesUntil);
  const rejection = expense && lastRejection(expense);

  // The project of a trip that is being corrected may no longer be active
  const projects =
    !expense || lookups.projects.some((p) => p.id === expense.projectId)
      ? lookups.projects
      : [...lookups.projects, { id: expense.projectId, code: expense.projectCode, name: expense.projectName, startDate: '2000-01-01', endDate: null }];

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const request = toTripRequest(values);
    if (!request) return; // the checks of the fields do not let it come this far
    setSending(true);
    try {
      if (expense) {
        await unwrap(api.PUT('/api/v1/trips/{id}', { params: { path: { id: expense.id } }, body: { trip: request, rowVersion } }));
        toast(rejection ? t('Expense #{{id}} is corrected and submitted to your manager again.', { id: expense.id }) : t('Changes saved.'));
      } else {
        const created = await unwrap(api.POST('/api/v1/trips', { body: request }));
        toast(t('Expense #{{id}} ({{amount}}) is submitted to your manager.', { id: created.id, amount: formatMoney(created.amount) }));
      }
      void refreshExpenses(client);
      goBack();
    } catch (e) {
      setSending(false);
      const errors = e instanceof ApiError ? e.fieldErrors : {};
      const own = fieldNames.filter((name) => errors[name]);
      own.forEach((name) => setError(name, { type: 'server', message: errors[name]?.join(' ') }));
      if (own.length === 0) setFormError(errorMessage(e));
    }
  });

  const time = (name: 'leftAt' | 'backAt', label: string) => (
    <View style={styles.time}>
      <TextField
        control={control}
        name={name}
        label={label}
        required
        rules={{ validate: (value) => parseTime(value) !== null || t('Enter a time, e.g. 08:30.') }}
        tidy={(value) => parseTime(value) ?? value}
        input={{ keyboardType: 'number-pad', maxLength: 5, placeholder: '08:00' }}
      />
    </View>
  );

  return (
    <FormFrame
      top={
        <PageHeader title={title} back={back}>
          <Text style={styles.total} maxFontSizeMultiplier={1.3} accessibilityLiveRegion="polite">
            {dates !== null && answer.data ? formatMoney(answer.data.total) : t('Say where you went and when')}
          </Text>
        </PageHeader>
      }
      error={formError}
      marked={Object.keys(formState.errors).length > 0}
      attempts={formState.submitCount}
      changed={formState.isDirty}
      submitTitle={expense ? (rejection ? t('Save and submit again') : t('Save')) : t('Submit expense')}
      busy={sending}
      onSubmit={() => void submit()}
    >
      {rejection && <Notice tone="warning" text={rejection.comment ? t('Your manager rejected it: "{{comment}}"', { comment: rejection.comment }) : t('Your manager rejected it without a comment.')} />}

      <FormSheet title={t('The trip')}>
        <SelectField
          control={control}
          name="countryCode"
          label={t('Country')}
          required
          hint={t('Several countries? Submit each part of the trip separately.')}
          options={lookups.countries.map((c) => ({ value: c.code, label: c.name, note: t('{{rate}} a day', { rate: formatMoney(c.rate) }) }))}
          rules={{ required: t('Choose a country.') }}
        />
        <View style={styles.pair}>
          <View style={styles.date}>
            <DateField control={control} name="from" label={t('Departure')} required max={today} rules={{ validate: (value) => (value === '' ? t('Choose a date.') : validateExpenseDate(value, today, value, lookups.hireDate)) }} />
          </View>
          {time('leftAt', t('Time'))}
        </View>
        <View style={styles.pair}>
          <View style={styles.date}>
            <DateField
              control={control}
              name="to"
              label={t('Return')}
              required
              min={from}
              max={today}
              rules={{
                validate: (value, all) => {
                  if (value === '') return t('Choose a date.');
                  const result = validateExpenseDate(value, today, expense?.expenseDate ?? null, lookups.hireDate);
                  if (result !== true) return result;
                  const whole = tripDates(all);
                  if (whole !== null && !endsAfterStart(whole)) return t('The trip cannot end before it starts.');
                  const project = projects.find((p) => String(p.id) === all.projectId);
                  return (
                    !project ||
                    (value >= project.startDate && (project.endDate === null || value <= project.endDate)) ||
                    t('The date must be within the project period ({{startDate}} – {{endDate}}).', { startDate: project.startDate, endDate: project.endDate ?? '…' })
                  );
                },
              }}
            />
          </View>
          {time('backAt', t('Time'))}
        </View>
        <Text style={type.meta}>{t('Count from your door to your door: the time on the road is part of the trip.')}</Text>
      </FormSheet>

      {answer.isError && dates !== null ? (
        <Notice text={errorMessage(answer.error)} />
      ) : (
        dates !== null &&
        answer.data && (
          <View style={styles.slip}>
            <PerDiemSlip trip={answer.data} />
          </View>
        )
      )}
      {outsideRates && (
        <Text style={type.meta}>
          {t('These rates are official from {{from}} to {{until}}. For other days check the amount yourself.', { from: lookups.ratesFrom, until: lookups.ratesUntil })}
        </Text>
      )}

      <FormSheet title={t('What it was for')}>
        <SelectField
          control={control}
          name="projectId"
          label={t('Project')}
          required
          options={projects.map((p) => ({ value: String(p.id), label: p.name, note: p.code }))}
          rules={{ required: t('Choose a project.'), deps: ['to'] }}
        />
        <TextField
          control={control}
          name="purpose"
          label={t('Purpose of the trip')}
          required
          hint={t('The per diem covers food and small costs. Submit the hotel and the tickets separately, with their documents.')}
          rules={{ validate: (value) => (value.trim().length >= 5 && value.trim().length <= 300) || t('The purpose must be 5 to 300 characters long.') }}
          input={{ multiline: true, maxLength: 300 }}
        />
      </FormSheet>
      <Text style={[type.link, styles.source]} onPress={() => void Linking.openURL(lookups.ratesSource)} accessibilityRole="link">
        {t('Official rates')}
      </Text>
    </FormFrame>
  );
}

const useStyles = makeStyles(() => ({
  total: { fontSize: 22, fontWeight: '600', lineHeight: 30, color: fixed.nightText, fontVariant: ['tabular-nums'] },
  // With large text the time goes to its own line
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  date: { flexGrow: 3, flexBasis: 170 },
  time: { flexGrow: 1, flexBasis: 96 },
  slip: { paddingHorizontal: 12, paddingBottom: 6 },
  source: { textAlign: 'center' },
}));
