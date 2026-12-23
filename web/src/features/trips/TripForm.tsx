import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Controller, useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { perDiemQuery } from '../../api/queries.ts';
import type { TripFormLookups, TripRequest } from '../../api/types.ts';
import { Combobox } from '../../components/Combobox.tsx';
import { DateField } from '../../components/DateField.tsx';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { validateExpenseDate } from '../../lib/dates.ts';
import { formatMoney } from '../../lib/format.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseTime } from '../../lib/time.ts';
import { PerDiemSlip } from './PerDiemSlip.tsx';
import { endsAfterStart, toTripRequest, tripDates, type TripFormValues } from './tripFormValues.ts';

// The form of a per diem. The person says where and when; the server works out the amount by the official rates,
// and it is printed next to the form while the form is being filled in.

const fieldNames = ['countryCode', 'from', 'leftAt', 'to', 'backAt', 'projectId', 'purpose'] as const;

interface TripFormProps {
  defaultValues: TripFormValues;
  lookups: TripFormLookups;
  /** "Today" in Lithuanian time. */
  today: string;
  /** When correcting: the day of return as it was, because the 90-day limit does not apply to it. */
  originalDate: string | null;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (request: TripRequest) => Promise<unknown>;
}

export function TripForm({ defaultValues, lookups, today, originalDate, submitLabel, cancelTo, onSubmit }: TripFormProps) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TripFormValues>({ defaultValues, mode: 'onSubmit', reValidateMode: 'onChange' });

  const [countryCode, from, leftAt, to, backAt] = useWatch({ control, name: ['countryCode', 'from', 'leftAt', 'to', 'backAt'] });
  const dates = tripDates({ countryCode, from, leftAt, to, backAt });
  const answer = useQuery({ ...perDiemQuery(dates), placeholderData: keepPreviousData });
  const outsideRates = dates !== null && (dates.from < lookups.ratesFrom || dates.to > lookups.ratesUntil);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const submit: SubmitHandler<TripFormValues> = async (values) => {
    setFormErrors([]);
    const request = toTripRequest(values);
    if (request === null) return; // the checks of the fields do not let it come this far
    try {
      await onSubmit(request);
    } catch (error) {
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError();
    }
  };

  const timeField = (name: 'leftAt' | 'backAt', label: string) => (
    <Field label={label} htmlFor={name} required error={errors[name]?.message}>
      {(a11y) => (
        <input
          {...a11y}
          className="input"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          placeholder="08:00"
          {...register(name, {
            validate: (value) => parseTime(value) !== null || t('Enter a time, e.g. 08:30.'),
            onBlur: (event: { target: { value: string } }) => {
              const time = parseTime(event.target.value);
              if (time !== null) setValue(name, time);
            },
          })}
        />
      )}
    </Field>
  );

  return (
    <div className="expense expense-edit">
      <div className="expense-doc" aria-live="polite">
        {answer.isError ? (
          <Notice kind="danger">{errorMessage(answer.error)}</Notice>
        ) : dates !== null && answer.data ? (
          <PerDiemSlip trip={answer.data}>
            <hr />
            <p className="slip-center">
              <a href={lookups.ratesSource} target="_blank" rel="noreferrer">
                {t('Official rates')}
              </a>
            </p>
          </PerDiemSlip>
        ) : (
          <div className="paper per-diem">
            <div className="slip torn">
              <p className="slip-shop">{t('Per diem')}</p>
              <p className="slip-center">{t('Say where you went and when. The amount will be printed here.')}</p>
            </div>
          </div>
        )}
        {outsideRates && (
          <p className="field-hint">
            {t('These rates are official from {{from}} to {{until}}. For other days check the amount yourself.', { from: lookups.ratesFrom, until: lookups.ratesUntil })}
          </p>
        )}
      </div>

      <section className="sheet form-sheet">
        <form noValidate onSubmit={handleSubmit(submit, () => scrollToFirstError())}>
          {formErrors.length > 0 && (
            <Notice kind="danger" title={t('Could not save')}>
              {formErrors.join(' ')}
            </Notice>
          )}
          <fieldset className="form-part">
            <legend>{t('The trip')}</legend>
            <div className="field">
              <Controller
                name="countryCode"
                control={control}
                rules={{ required: t('Choose a country.') }}
                render={({ field }) => (
                  <Combobox
                    id="countryCode"
                    label={t('Country')}
                    required
                    allLabel={t('– choose –')}
                    value={field.value}
                    invalid={errors.countryCode !== undefined}
                    describedBy={errors.countryCode ? 'countryCode-error' : 'countryCode-hint'}
                    options={lookups.countries.map((c) => ({ value: c.code, label: c.name, search: formatMoney(c.rate) }))}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.countryCode ? (
                <p id="countryCode-error" className="field-error" role="alert">
                  {errors.countryCode.message}
                </p>
              ) : (
                <p id="countryCode-hint" className="field-hint">
                  {t('Several countries? Submit each part of the trip separately.')}
                </p>
              )}
            </div>

            <div className="day-and-time">
              <div className="field">
                <Controller
                  name="from"
                  control={control}
                  rules={{ validate: (value) => validateExpenseDate(value, today, value, lookups.hireDate) }}
                  render={({ field }) => <DateField label={t('Departure date')} required value={field.value} onChange={field.onChange} max={today} invalid={errors.from !== undefined} />}
                />
                {errors.from && (
                  <p className="field-error" role="alert">
                    {errors.from.message}
                  </p>
                )}
              </div>
              {timeField('leftAt', t('Departure time'))}
            </div>
            <div className="day-and-time">
              <div className="field">
                <Controller
                  name="to"
                  control={control}
                  rules={{
                    validate: (value, values) => {
                      const result = validateExpenseDate(value, today, originalDate, lookups.hireDate);
                      if (result !== true) return result;
                      const all = tripDates(values);
                      if (all !== null && !endsAfterStart(all)) return t('The trip cannot end before it starts.');
                      const project = lookups.projects.find((p) => String(p.id) === values.projectId);
                      if (project && (value < project.startDate || (project.endDate !== null && value > project.endDate))) {
                        return t('The date must be within the project period ({{startDate}} – {{endDate}}).', { startDate: project.startDate, endDate: project.endDate ?? '…' });
                      }
                      return true;
                    },
                  }}
                  render={({ field }) => <DateField label={t('Return date')} required value={field.value} onChange={field.onChange} min={from} max={today} invalid={errors.to !== undefined} />}
                />
                {errors.to && (
                  <p className="field-error" role="alert">
                    {errors.to.message}
                  </p>
                )}
              </div>
              {timeField('backAt', t('Return time'))}
            </div>
            <p className="field-hint day-and-time-hint">{t('Count from your door to your door: the time on the road is part of the trip.')}</p>
          </fieldset>

          <fieldset className="form-part">
            <legend>{t('What it was for')}</legend>
            <div className="field">
              <Controller
                name="projectId"
                control={control}
                rules={{ required: t('Choose a project.'), deps: ['to'] }}
                render={({ field }) => (
                  <Combobox
                    id="projectId"
                    label={t('Project')}
                    required
                    allLabel={t('– choose –')}
                    value={field.value}
                    invalid={errors.projectId !== undefined}
                    describedBy={errors.projectId ? 'projectId-error' : undefined}
                    options={lookups.projects.map((p) => ({ value: String(p.id), label: `${p.code} – ${p.name}` }))}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.projectId && (
                <p id="projectId-error" className="field-error" role="alert">
                  {errors.projectId.message}
                </p>
              )}
            </div>
            <Field
              label={t('Purpose of the trip')}
              htmlFor="purpose"
              required
              error={errors.purpose?.message}
              hint={t('The per diem covers food and small costs. Submit the hotel and the tickets separately, with their documents.')}
            >
              {(a11y) => (
                <textarea
                  {...a11y}
                  className="input"
                  rows={2}
                  maxLength={300}
                  {...register('purpose', {
                    validate: (value) => {
                      const length = value.trim().length;
                      return (length >= 5 && length <= 300) || t('The purpose must be 5 to 300 characters long.');
                    },
                  })}
                />
              )}
            </Field>
          </fieldset>

          <div className="form-actions">
            <Link to={cancelTo} className="button button-quiet">
              {t('Cancel')}
            </Link>
            <button type="submit" className="button button-main" disabled={isSubmitting}>
              {submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
