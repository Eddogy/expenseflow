import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { setupQuery } from '../../api/queries.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { isWorkEmail, PASSWORD } from '../../lib/patterns.ts';

// Registration only with a work email; the administrator activates the account later.

interface RegisterValues {
  email: string;
  password: string;
  confirmPassword: string;
}

export function RegisterPage() {
  const { t } = useTranslation();
  const setup = useQuery(setupQuery());
  if (setup.isPending) return <Loading />;
  if (setup.isError) return <ErrorNotice error={setup.error} onRetry={() => void setup.refetch()} />;
  if (setup.data.emailDomain !== '') return <RegisterForm domain={setup.data.emailDomain} />;
  return (
    <>
      <h1>{t('New account')}</h1>
      <p className="auth-intro">{t('Only invited people can join. Ask your administrator for a link.')}</p>
      <p className="auth-links">
        <Link to="/login">{t('Back to sign in')}</Link>
      </p>
    </>
  );
}

function RegisterForm({ domain }: { domain: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    setError,
    formState: { errors },
  } = useForm<RegisterValues>({ defaultValues: { email: '', password: '', confirmPassword: '' }, mode: 'onSubmit', reValidateMode: 'onChange' });

  // The server checks the same rules, because browser checks can be bypassed; its errors are shown next to the fields
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const registerAccount = useMutation({
    mutationFn: (values: RegisterValues) => ensureOk(api.POST('/api/v1/auth/register', { body: { email: values.email, password: values.password } })),
    onSuccess: () => {
      // The answer is the same for a new and an existing account, so it does not reveal which emails are registered
      void navigate('/login', {
        replace: true,
        state: { flash: t('Your registration is received. You can sign in once an administrator activates the account.') },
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
      <h1>{t('New account')}</h1>
      <p className="auth-intro">{t('Use your work email (@{{workEmailDomain}}). An administrator activates the account.', { workEmailDomain: domain })}</p>
      {formErrors.length > 0 && (
        <Notice kind="danger" title={t('Could not create the account')}>
          {formErrors.join(' ')}
        </Notice>
      )}
      <form noValidate onSubmit={handleSubmit(submit)}>
        <Field label={t('Work email')} htmlFor="email" required hideMark error={errors.email?.message}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              className="input"
              autoComplete="username"
              placeholder={`${t('name.surname')}@${domain}`}
              {...register('email', {
                required: t('Enter your email.'),
                validate: (v) => isWorkEmail(v.trim(), domain) || t('Only a work email (@{{workEmailDomain}}) can be used.', { workEmailDomain: domain }),
              })}
            />
          )}
        </Field>
        <Field
          label={t('Password')}
          htmlFor="password"
          required
          hideMark
          error={errors.password?.message}
          hint={t('At least 8 characters: lower and upper case letters, a digit and a special character (such as !).')}
        >
          {(a11y) => (
            <PasswordInput
              {...a11y}
              autoComplete="new-password"
              {...register('password', {
                required: t('Enter a password.'),
                pattern: { value: PASSWORD, message: t('Password: at least 8 characters with lower and upper case letters, a digit and a special character.') },
                // Otherwise "do not match" would stay even after the passwords match
                onChange: () => {
                  if (getValues('confirmPassword') !== '') void trigger('confirmPassword');
                },
              })}
            />
          )}
        </Field>
        <Field label={t('Repeat the password')} htmlFor="confirmPassword" required hideMark error={errors.confirmPassword?.message}>
          {(a11y) => (
            <PasswordInput
              {...a11y}
              autoComplete="new-password"
              {...register('confirmPassword', {
                required: t('Repeat the password.'),
                validate: (value, values) => value === values.password || t('The passwords do not match.'),
              })}
            />
          )}
        </Field>
        <button type="submit" className="button button-main button-wide" disabled={registerAccount.isPending}>
          {t('Create an account')}
        </button>
      </form>
      <p className="auth-links">
        {t('Already have an account?')} <Link to="/login">{t('Sign in')}</Link>
      </p>
    </>
  );
}
