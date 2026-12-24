import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { PASSWORD } from '../../lib/patterns.ts';

export interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface Props {
  /** Someone who arrived with a one-time link does not know the current password. */
  askCurrent: boolean;
  submitLabel: string;
  save: (values: PasswordValues) => Promise<unknown>;
  onSaved: () => void;
}

/** New password form, shared by "change my password" and the one-time link. */
export function PasswordForm({ askCurrent, submitLabel, save, onSaved }: Props) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    setError,
    formState: { errors },
  } = useForm<PasswordValues>({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' }, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: onSaved,
    onError: (error) => {
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, ['currentPassword', 'newPassword']) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
    },
  });
  const submit: SubmitHandler<PasswordValues> = (values) => {
    setFormErrors([]);
    mutation.mutate(values);
  };

  return (
    <form noValidate onSubmit={handleSubmit(submit)}>
      {formErrors.length > 0 && (
        <Notice kind="danger" title={t('Could not change the password')}>
          {formErrors.join(' ')}
        </Notice>
      )}
      {askCurrent && (
        <Field label={t('Current password')} htmlFor="currentPassword" required hideMark error={errors.currentPassword?.message}>
          {(a11y) => <PasswordInput {...a11y} autoComplete="current-password" {...register('currentPassword', { required: t('Enter your current password.') })} />}
        </Field>
      )}
      <Field
        label={t('New password')}
        htmlFor="newPassword"
        required
        hideMark
        error={errors.newPassword?.message}
        hint={t('At least 8 characters: lower and upper case letters, a digit and a special character (such as !).')}
      >
        {(a11y) => (
          <PasswordInput
            {...a11y}
            autoComplete="new-password"
            {...register('newPassword', {
              required: t('Enter a new password.'),
              pattern: { value: PASSWORD, message: t('Password: at least 8 characters with lower and upper case letters, a digit and a special character.') },
              validate: (value, values) => !askCurrent || value !== values.currentPassword || t('The new password must differ from the current one.'),
              // Otherwise "do not match" would stay after the two become equal
              onChange: () => {
                if (getValues('confirmPassword') !== '') void trigger('confirmPassword');
              },
            })}
          />
        )}
      </Field>
      <Field label={t('Repeat the new password')} htmlFor="confirmPassword" required hideMark error={errors.confirmPassword?.message}>
        {(a11y) => (
          <PasswordInput
            {...a11y}
            autoComplete="new-password"
            {...register('confirmPassword', {
              required: t('Repeat the new password.'),
              validate: (value, values) => value === values.newPassword || t('The passwords do not match.'),
            })}
          />
        )}
      </Field>
      <button type="submit" className="button button-main button-wide" disabled={mutation.isPending}>
        {submitLabel}
      </button>
    </form>
  );
}
