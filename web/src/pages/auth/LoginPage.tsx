import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, ensureOk } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { fetchMe, ME_KEY } from '../../auth/useAuth.ts';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { EMAIL, WORK_EMAIL_DOMAIN } from '../../lib/patterns.ts';

// P1: prisijungimas. Serveris nustato HttpOnly slapuką, todėl svetainė jokių žetonų nesaugo.

interface LoginValues {
  email: string;
  password: string;
}

/** Kur grįžti po prisijungimo. Tik vidinis kelias (ne „//svetima.lt“), kad nebūtų atviros peradresacijos (open redirect). */
function safeTarget(from: unknown): string {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

export function LoginPage() {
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
      // Laukiame naujo „kas aš?“: kitaip talpykloje likęs null nuvestų atgal į /login. Kartu gaunamas CSRF žetonas.
      await client.fetchQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 0 });
      void navigate(safeTarget((location.state as { from?: unknown } | null)?.from), { replace: true });
    },
  });

  // Slaptažodžio taisyklių netikriname: ar jis teisingas, žino tik serveris
  const submit: SubmitHandler<LoginValues> = (values) => login.mutate(values);

  return (
    <>
      <h1>Prisijungimas</h1>
      {login.isError && (
        <Notice kind="danger" title="Nepavyko prisijungti">
          {errorMessage(login.error)}
        </Notice>
      )}
      {/* noValidate – klaidos lietuviškai prie laukų, ne naršyklės burbulai */}
      <form noValidate onSubmit={handleSubmit(submit)}>
        <Field label="El. paštas" htmlFor="email" required hideMark error={errors.email?.message}>
          {(a11y) => (
            <input
              {...a11y}
              type="email"
              className="input"
              autoComplete="username"
              placeholder={`vardas.pavarde@${WORK_EMAIL_DOMAIN}`}
              {...register('email', {
                required: 'Įveskite el. paštą.',
                pattern: { value: EMAIL, message: 'Neteisingas el. pašto adresas.' },
              })}
            />
          )}
        </Field>
        <Field label="Slaptažodis" htmlFor="password" required hideMark error={errors.password?.message}>
          {(a11y) => (
            <PasswordInput {...a11y} autoComplete="current-password" {...register('password', { required: 'Įveskite slaptažodį.' })} />
          )}
        </Field>
        <button type="submit" className="btn btn-primary btn-block" disabled={login.isPending}>
          {login.isPending ? 'Jungiamasi…' : 'Prisijungti'}
        </button>
      </form>
      <p className="auth-links">
        Neturite paskyros? <Link to="/register">Registruotis</Link>
      </p>
    </>
  );
}
