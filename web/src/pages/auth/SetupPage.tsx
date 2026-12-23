import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { setupQuery } from '../../api/queries.ts';
import { fetchMe, ME_KEY } from '../../auth/useAuth.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PasswordInput } from '../../components/PasswordInput.tsx';
import { COMPANY_CODE, EMAIL, PASSWORD, ibanProblem, VAT_CODE } from '../../lib/patterns.ts';

// The first start in a company: three short steps, and the person is already signed in. It works only while the system is empty.

interface SetupValues {
  setupCode: string;
  vatCode: string;
  name: string;
  code: string;
  address: string;
  iban: string;
  firstName: string;
  lastName: string;
  position: string;
  email: string;
  password: string;
}

const steps: readonly (readonly FieldPath<SetupValues>[])[] = [
  ['setupCode', 'vatCode'],
  ['name', 'code', 'address', 'iban'],
  ['firstName', 'lastName', 'position', 'email', 'password'],
];
const fieldNames = steps.flat();

/** The start script opens /setup#code=…, so that nobody has to copy the code by hand. */
const codeFromLink = () => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('code') ?? '';

export function SetupPage() {
  const setup = useQuery(setupQuery());
  if (setup.isPending) return <Loading />;
  if (setup.isError) return <ErrorNotice error={setup.error} onRetry={() => void setup.refetch()} />;
  return setup.data.isNeeded ? <SetupForm /> : <Navigate to="/login" replace />;
}

function SetupForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [step, setStep] = useState(0);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const {
    register,
    trigger,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<SetupValues>({
    defaultValues: { setupCode: codeFromLink(), vatCode: '', name: '', code: '', address: '', iban: '', firstName: '', lastName: '', position: '', email: '', password: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  // After a step the title gets the focus: a screen reader reads where the person is now
  const title = useRef<HTMLHeadingElement>(null);
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current !== step) title.current?.focus();
    lastStep.current = step;
  }, [step]);

  const showErrors = (error: unknown) => {
    const byField = error instanceof ApiError && Object.keys(error.fieldErrors).length > 0;
    const unmatched = byField ? applyFieldErrors(error, setError, fieldNames) : [];
    setFormErrors(byField ? unmatched : [errorMessage(error)]);
    if (byField) {
      // The mistake may be in a step that is already behind
      const wrong = steps.findIndex((names) => names.some((name) => Object.keys(error.fieldErrors).some((key) => key.toLowerCase().endsWith(name.toLowerCase()))));
      if (wrong >= 0) setStep(wrong);
    }
  };

  const find = useMutation({
    mutationFn: () => {
      const { setupCode, vatCode } = getValues();
      return unwrap(api.POST('/api/v1/setup/company', { body: { setupCode: setupCode.trim(), vatCode: vatCode.trim() || null } }));
    },
    onSuccess: (company) => {
      if (company.found) {
        setValue('name', company.name ?? '');
        setValue('address', company.address ?? '');
      }
      setStep(1);
    },
    onError: showErrors,
  });

  const finish = useMutation({
    mutationFn: () => {
      const v = getValues();
      return ensureOk(
        api.POST('/api/v1/setup', {
          body: {
            setupCode: v.setupCode.trim(),
            company: {
              name: v.name.trim(),
              code: v.code.trim() || null,
              vatCode: clean(v.vatCode) || null,
              address: v.address.trim() || null,
              iban: clean(v.iban) || null,
              bic: null,
              emailDomain: null, // the server takes it from the email of this person
              perDiemBasis: 'Official',
              perDiemPercent: 100,
            },
            person: { firstName: v.firstName.trim(), lastName: v.lastName.trim(), position: v.position.trim(), email: v.email.trim(), password: v.password },
          },
        }),
      );
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: setupQuery().queryKey });
      await client.fetchQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 0 });
      void navigate('/', { replace: true, state: { flash: t('Everything is saved. Welcome!') } });
    },
    onError: showErrors,
  });

  const next = async () => {
    setFormErrors([]);
    if (!(await trigger(steps[step], { shouldFocus: true }))) return;
    if (step === 0) find.mutate();
    else if (step === 1) setStep(2);
    else finish.mutate();
  };

  const busy = find.isPending || finish.isPending;
  const name = (what: string) => (v: string) => (v.trim().length >= 2 && v.trim().length <= 50) || t('{{what}}: 2 to 50 characters.', { what });

  return (
    <>
      <title>{`${t('First start')} – ExpenseFlow`}</title>
      <p className="setup-step">{t('Step {{step}} of {{count}}', { step: step + 1, count: steps.length })}</p>
      <h1 ref={title} tabIndex={-1}>
        {[t("Let's start"), t('Your company'), t('And you')][step]}
      </h1>
      {step === 0 && <p className="auth-intro">{t('The system is empty and only you can open it: the code was printed when it was started.')}</p>}
      {step === 2 && <p className="auth-intro">{t('You will be the administrator: you add people and give them their rights.')}</p>}
      {formErrors.length > 0 && (
        <Notice kind="danger" title={t('Could not save')}>
          {formErrors.join(' ')}
        </Notice>
      )}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void next();
        }}
      >
        {step === 0 && (
          <>
            <Field label={t('Setup code')} htmlFor="setupCode" required hideMark error={errors.setupCode?.message} hint={t('Eight letters and digits from the window where the program was started.')}>
              {(a11y) => (
                <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX" {...register('setupCode', { validate: (v) => v.trim() !== '' || t('Enter the setup code.') })} />
              )}
            </Field>
            <Field label={t('VAT number of the company')} htmlFor="vatCode" error={errors.vatCode?.message} hint={t('The name and the address come from the public register. Not a VAT payer? Leave it empty.')}>
              {(a11y) => (
                <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} placeholder="LT…" {...register('vatCode', { validate: (v) => clean(v) === '' || VAT_CODE.test(clean(v)) || t('VAT number: LT and 9 or 12 digits.') })} />
              )}
            </Field>
          </>
        )}
        {step === 1 && (
          <>
            <Field label={t('Name of the company')} htmlFor="name" required error={errors.name?.message}>
              {(a11y) => (
                <input {...a11y} className="input" autoComplete="organization" {...register('name', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || t('The name must be 2 to 100 characters long.') })} />
              )}
            </Field>
            <Field label={t('Company code')} htmlFor="code" error={errors.code?.message}>
              {(a11y) => (
                <input {...a11y} className="input mono" inputMode="numeric" autoComplete="off" {...register('code', { validate: (v) => v.trim() === '' || COMPANY_CODE.test(v.trim()) || t('Company code: 9 digits.') })} />
              )}
            </Field>
            <Field label={t('Address')} htmlFor="address" error={errors.address?.message}>
              {(a11y) => <input {...a11y} className="input" autoComplete="street-address" {...register('address', { maxLength: { value: 150, message: t('The address can be up to 150 characters long.') } })} />}
            </Field>
            <Field label={t('Bank account (IBAN)')} htmlFor="iban" error={errors.iban?.message} hint={t('Expenses are paid back from it. You can add it later.')}>
              {(a11y) => <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} {...register('iban', { validate: (v) => ibanProblem(v) ?? true })} />}
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            <div className="field-pair">
              <Field label={t('First name')} htmlFor="firstName" required hideMark error={errors.firstName?.message}>
                {(a11y) => <input {...a11y} className="input" {...register('firstName', { validate: name(t('First name')) })} />}
              </Field>
              <Field label={t('Last name')} htmlFor="lastName" required hideMark error={errors.lastName?.message}>
                {(a11y) => <input {...a11y} className="input" {...register('lastName', { validate: name(t('Last name')) })} />}
              </Field>
            </div>
            <Field label={t('Position')} htmlFor="position" required hideMark error={errors.position?.message}>
              {(a11y) => (
                <input {...a11y} className="input" autoComplete="organization-title" {...register('position', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 60) || t('The position must be 2 to 60 characters long.') })} />
              )}
            </Field>
            <Field label={t('Work email')} htmlFor="email" required hideMark error={errors.email?.message}>
              {(a11y) => (
                <input {...a11y} type="email" className="input" autoComplete="username" {...register('email', { required: t('Enter your email.'), pattern: { value: EMAIL, message: t('This email address is not valid.') } })} />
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
                  })}
                />
              )}
            </Field>
          </>
        )}
        <button type="submit" className="button button-main button-wide" disabled={busy}>
          {step === 2 ? (busy ? t('Saving…') : t('Finish')) : busy ? t('Checking…') : t('Continue')}
        </button>
        {step > 0 && (
          <button type="button" className="button button-quiet button-wide" disabled={busy} onClick={() => setStep(step - 1)}>
            {t('Back')}
          </button>
        )}
      </form>
    </>
  );
}

const clean = (code: string) => code.replaceAll(' ', '').toUpperCase();
