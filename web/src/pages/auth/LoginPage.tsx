import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { setupQuery } from '../../api/queries.ts';
import { fetchMe, ME_KEY } from '../../auth/useAuth.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { EMAIL } from '../../lib/patterns.ts';

// Sign-in. The server sets an HttpOnly cookie, so the website keeps no tokens.

interface LoginValues {
  email: string;
  password: string;
}

/** Where to return after signing in. Only an internal path (not "//other.lt"), so that there is no open redirect. */
function safeTarget(from: unknown): string {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const client = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ defaultValues: { email: '', password: '' }, mode: 'onSubmit', reValidateMode: 'onChange' });

  const login = useMutation({
    mutationFn: (values: LoginValues) => ensureOk(api.POST('/api/v1/auth/login', { body: values })),
    onSuccess: async () => {
      // Wait for a new "who am I?": otherwise the null left in the cache would lead back to /login. The CSRF token comes with it.
      await client.fetchQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 0 });
      void navigate(safeTarget((location.state as { from?: unknown } | null)?.from), { replace: true });
    },
  });

  const setup = useQuery(setupQuery());
  const domain = setup.data?.emailDomain;

  // The password rules are not checked: only the server knows whether the password is right
  const submit: SubmitHandler<LoginValues> = (values) => login.mutate(values);

  // An empty system: there is nobody who could sign in
  if (setup.data?.isNeeded) return <Navigate to="/setup" replace />;

  return (
    <>
      <h1>{t('Sign in to ExpenseFlow')}</h1>
      {login.isError && (
        <Notice kind="danger" title={t('Could not sign in')}>
          {errorMessage(login.error)}
        </Notice>
      )}
      {/* noValidate: our own errors next to the fields, not the bubbles of the browser */}
      <form noValidate onSubmit={handleSubmit(submit)}>
        <Field label={t('Email')} htmlFor="email" required hideMark error={errors.email?.message}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              className="input"
              autoComplete="username"
              placeholder={domain ? `${t('name.surname')}@${domain}` : undefined}
              {...register('email', {
                required: t('Enter your email.'),
                pattern: { value: EMAIL, message: t('This email address is not valid.') },
              })}
            />
          )}
        </Field>
        <Field label={t('Password')} htmlFor="password" required hideMark error={errors.password?.message}>
          {(a11y) => (
            <PasswordInput {...a11y} autoComplete="current-password" {...register('password', { required: t('Enter a password.') })} />
          )}
        </Field>
        <button type="submit" className="button button-main button-wide" disabled={login.isPending}>
          {login.isPending ? t('Signing in…') : t('Sign in')}
        </button>
      </form>
      <p className="auth-links">
        {/* Without a domain of the company nobody registers: people come with invitations */}
        {domain === '' ? t('No account yet? Ask your administrator for an invitation.') : <>{t('No account yet?')} <Link to="/register">{t('Create an account')}</Link></>}
      </p>
    </>
  );
}
