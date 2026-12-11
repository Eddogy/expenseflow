import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { PASSWORD, WORK_EMAIL, WORK_EMAIL_DOMAIN } from '../../lib/patterns.ts';

// P2: registracija tik darbo el. paštu (R20); paskyrą vėliau aktyvuoja administratorius.

interface RegisterValues {
  email: string;
  password: string;
  confirmPassword: string;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    setError,
    formState: { errors },
  } = useForm<RegisterValues>({ defaultValues: { email: '', password: '', confirmPassword: '' }, mode: 'onSubmit', reValidateMode: 'onChange' });

  // Serveris tikrina tas pačias taisykles, nes naršyklės patikrą galima apeiti; jo klaidos rodomos prie laukų
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const registerAccount = useMutation({
    mutationFn: (values: RegisterValues) => ensureOk(api.POST('/api/v1/auth/register', { body: { email: values.email, password: values.password } })),
    onSuccess: () => {
      // Atsakymas vienodas ir naujai, ir esamai paskyrai – neatskleidžiame, kurie el. paštai užregistruoti
      void navigate('/login', {
        replace: true,
        state: { flash: 'Registracija priimta. Paskyrą aktyvuos administratorius – tada galėsite prisijungti.' },
      });
    },
    onError: (error) => {
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, ['email', 'password']) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
    },
  });

  const submit: SubmitHandler<RegisterValues> = (values) => {
    setFormErrors([]);
    registerAccount.mutate(values);
  };

  return (
    <>
      <h1>Registracija</h1>
      <p className="auth-intro">Registruotis galima tik darbo el. paštu (@{WORK_EMAIL_DOMAIN}). Paskyrą aktyvuos administratorius.</p>
      {formErrors.length > 0 && (
        <Notice kind="danger" title="Registracija nepavyko">
          {formErrors.join(' ')}
        </Notice>
      )}
      <form noValidate onSubmit={handleSubmit(submit)}>
        <Field label="Darbo el. paštas" htmlFor="email" required hideMark error={errors.email?.message}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              className="input"
              autoComplete="username"
              placeholder={`vardas.pavarde@${WORK_EMAIL_DOMAIN}`}
              {...register('email', {
                required: 'Įveskite el. paštą.',
                pattern: { value: WORK_EMAIL, message: `Registruotis galima tik darbo el. paštu (@${WORK_EMAIL_DOMAIN}).` },
              })}
            />
          )}
        </Field>
        <Field
          label="Slaptažodis"
          htmlFor="password"
          required
          hideMark
          error={errors.password?.message}
          hint="Bent 8 ženklai: mažoji ir didžioji raidė, skaitmuo ir specialusis ženklas (pvz., !)."
        >
          {(a11y) => (
            <PasswordInput
              {...a11y}
              autoComplete="new-password"
              {...register('password', {
                required: 'Įveskite slaptažodį.',
                pattern: { value: PASSWORD, message: 'Slaptažodis: bent 8 ženklai, mažoji ir didžioji raidė, skaitmuo ir specialusis ženklas.' },
                // Kitaip „nesutampa“ liktų ir slaptažodžiams sutapus
                onChange: () => {
                  if (getValues('confirmPassword') !== '') void trigger('confirmPassword');
                },
              })}
            />
          )}
        </Field>
        <Field label="Pakartokite slaptažodį" htmlFor="confirmPassword" required hideMark error={errors.confirmPassword?.message}>
          {(a11y) => (
            <PasswordInput
              {...a11y}
              autoComplete="new-password"
              {...register('confirmPassword', {
                required: 'Pakartokite slaptažodį.',
                validate: (value, values) => value === values.password || 'Slaptažodžiai nesutampa.',
              })}
            />
          )}
        </Field>
        <button type="submit" className="btn btn-primary btn-block" disabled={registerAccount.isPending}>
          Registruotis
        </button>
      </form>
      <p className="auth-links">
        Jau turite paskyrą? <Link to="/login">Prisijungti</Link>
      </p>
    </>
  );
}
