import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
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
        <Notice kind="danger" title="Slaptažodžio pakeisti nepavyko">
          {formErrors.join(' ')}
        </Notice>
      )}
      {askCurrent && (
        <Field label="Dabartinis slaptažodis" htmlFor="currentPassword" required hideMark error={errors.currentPassword?.message}>
          {(a11y) => <PasswordInput {...a11y} autoComplete="current-password" {...register('currentPassword', { required: 'Įveskite dabartinį slaptažodį.' })} />}
        </Field>
      )}
      <Field
        label="Naujas slaptažodis"
        htmlFor="newPassword"
        required
        hideMark
        error={errors.newPassword?.message}
        hint="Bent 8 ženklai: mažoji ir didžioji raidė, skaitmuo ir specialusis ženklas (pvz., !)."
      >
        {(a11y) => (
          <PasswordInput
            {...a11y}
            autoComplete="new-password"
            {...register('newPassword', {
              required: 'Įveskite naują slaptažodį.',
              pattern: { value: PASSWORD, message: 'Slaptažodis: bent 8 ženklai, mažoji ir didžioji raidė, skaitmuo ir specialusis ženklas.' },
              validate: (value, values) => !askCurrent || value !== values.currentPassword || 'Naujas slaptažodis turi skirtis nuo dabartinio.',
              // Otherwise "do not match" would stay after the two become equal
              onChange: () => {
                if (getValues('confirmPassword') !== '') void trigger('confirmPassword');
              },
            })}
          />
        )}
      </Field>
      <Field label="Pakartokite naują slaptažodį" htmlFor="confirmPassword" required hideMark error={errors.confirmPassword?.message}>
        {(a11y) => (
          <PasswordInput
            {...a11y}
            autoComplete="new-password"
            {...register('confirmPassword', {
              required: 'Pakartokite naują slaptažodį.',
              validate: (value, values) => value === values.newPassword || 'Slaptažodžiai nesutampa.',
            })}
          />
        )}
      </Field>
      <button type="submit" className="btn btn-primary btn-block" disabled={mutation.isPending}>
        {submitLabel}
      </button>
    </form>
  );
}
