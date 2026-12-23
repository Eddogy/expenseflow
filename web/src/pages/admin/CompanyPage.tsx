import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { companyQuery } from '../../api/queries.ts';
import type { Company, PerDiemBasis } from '../../api/types.ts';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { BuyerPreview } from '../../features/catalog/Previews.tsx';
import { BIC, COMPANY_CODE, EMAIL_DOMAIN, ibanProblem, VAT_CODE } from '../../lib/patterns.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { showToast } from '../../lib/toast.ts';

// Our own company: what is printed on invoices, the account the money leaves from, who may register and how per diems are paid.

export function CompanyPage() {
  const { t } = useTranslation();
  const company = useQuery(companyQuery());
  const header = <PageHeader title={t('Company')} subtitle={t('Used for invoices, payments and per diems.')} />;
  if (company.isPending) return <>{header}<Loading /></>;
  if (company.isError) return <>{header}<ErrorNotice error={company.error} onRetry={() => void company.refetch()} /></>;
  return (
    <>
      {header}
      {/* key: after saving, the form starts again from what the server has */}
      <CompanyForm key={company.data.rowVersion} company={company.data} />
    </>
  );
}

interface CompanyValues {
  name: string;
  code: string;
  vatCode: string;
  address: string;
  iban: string;
  bic: string;
  emailDomain: string;
  perDiemBasis: PerDiemBasis;
  perDiemPercent: string;
}

const fieldNames = ['name', 'code', 'vatCode', 'address', 'iban', 'bic', 'emailDomain', 'perDiemBasis', 'perDiemPercent'] as const;
/** The least a company may pay of the official rate. */
const least: Record<PerDiemBasis, number> = { Official: 100, CollectiveAgreement: 50, CompanyPolicy: 65 };
const compact = (code: string) => code.replaceAll(' ', '').toUpperCase();

function CompanyForm({ company }: { company: Company }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    trigger,
    getValues,
    formState: { errors, isDirty },
  } = useForm<CompanyValues>({ defaultValues: { ...company, perDiemPercent: String(company.perDiemPercent) }, mode: 'onSubmit', reValidateMode: 'onChange' });
  const [name, code, vatCode, address, basis] = useWatch({ control, name: ['name', 'code', 'vatCode', 'address', 'perDiemBasis'] });

  const save = useMutation({
    mutationFn: (v: CompanyValues) =>
      unwrap(
        api.PUT('/api/v1/company', {
          body: {
            company: {
              name: v.name.trim(),
              code: v.code.trim() || null,
              vatCode: compact(v.vatCode) || null,
              address: v.address.trim() || null,
              iban: compact(v.iban) || null,
              bic: compact(v.bic) || null,
              emailDomain: v.emailDomain.trim().replace(/^@/, '') || null,
              perDiemBasis: v.perDiemBasis,
              perDiemPercent: v.perDiemBasis === 'Official' ? 100 : Number(v.perDiemPercent),
            },
            rowVersion: company.rowVersion,
          },
        }),
      ),
    onSuccess: (saved) => {
      showToast(t('Changes saved.'));
      client.setQueryData(companyQuery().queryKey, saved);
      for (const queryKey of [['setup'], ['dashboard'], ['lookups'], ['payments'], ['per-diem']]) void client.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      const unmatched = error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : [];
      setFormErrors(error instanceof ApiError && Object.keys(error.fieldErrors).length > 0 ? unmatched : [errorMessage(error)]);
      scrollToFirstError();
    },
  });

  const find = useMutation({
    mutationFn: () => unwrap(api.GET('/api/v1/company/registry/{vatCode}', { params: { path: { vatCode: compact(getValues('vatCode')) } } })),
    onSuccess: (found) => {
      if (!found.found) {
        setError('vatCode', { message: t('The register of VAT payers does not know this number or does not answer now. Type the data yourself.') });
        return;
      }
      setValue('name', found.name ?? '', { shouldDirty: true, shouldValidate: true });
      setValue('address', found.address ?? '', { shouldDirty: true });
    },
    onError: (error) => setError('vatCode', { message: errorMessage(error) }),
  });

  return (
    <div className="form-cols">
      <section className="form-page">
        <form
          noValidate
          onSubmit={handleSubmit((values) => {
            setFormErrors([]);
            save.mutate(values);
          })}
        >
          {formErrors.length > 0 && (
            <Notice kind="danger" title={t('Could not save')}>
              {formErrors.join(' ')}
            </Notice>
          )}
          <Field label={t('VAT number')} htmlFor="vatCode" error={errors.vatCode?.message} hint={t('"Find" takes the name and the address from the public register. Not a VAT payer? Leave it empty.')}>
            {(a11y) => (
              <div className="with-button">
                <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} {...register('vatCode', { validate: (v) => compact(v) === '' || VAT_CODE.test(compact(v)) || t('VAT number: LT and 9 or 12 digits.') })} />
                <button type="button" className="button button-second" disabled={find.isPending || vatCode.trim() === ''} onClick={() => void trigger('vatCode').then((right) => right && find.mutate())}>
                  {find.isPending ? t('Searching…') : t('Find')}
                </button>
              </div>
            )}
          </Field>
          <Field label={t('Name of the company')} htmlFor="name" required error={errors.name?.message}>
            {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('name', { validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || t('The name must be 2 to 100 characters long.') })} />}
          </Field>
          <Field label={t('Company code')} htmlFor="code" error={errors.code?.message}>
            {(a11y) => <input {...a11y} className="input mono" inputMode="numeric" autoComplete="off" {...register('code', { validate: (v) => v.trim() === '' || COMPANY_CODE.test(v.trim()) || t('Company code: 9 digits.') })} />}
          </Field>
          <Field label={t('Address')} htmlFor="address" error={errors.address?.message}>
            {(a11y) => <input {...a11y} className="input" autoComplete="off" {...register('address', { maxLength: { value: 150, message: t('The address can be up to 150 characters long.') } })} />}
          </Field>

          <h2 className="form-chapter">{t('Payments')}</h2>
          <Field label={t('Bank account (IBAN)')} htmlFor="iban" error={errors.iban?.message} hint={t('The money leaves from this account. Changes are recorded in the audit log.')}>
            {(a11y) => <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} {...register('iban', { validate: (v) => ibanProblem(v) ?? true })} />}
          </Field>
          <Field label={t('Bank code (BIC)')} htmlFor="bic" error={errors.bic?.message} hint={t('Only if your bank asks for it.')}>
            {(a11y) => <input {...a11y} className="input upper mono" autoComplete="off" spellCheck={false} {...register('bic', { validate: (v) => compact(v) === '' || BIC.test(compact(v)) || t('Bank code (BIC): 8 or 11 letters and digits.') })} />}
          </Field>

          <h2 className="form-chapter">{t('New people')}</h2>
          <Field label={t('Work email ends with')} htmlFor="emailDomain" error={errors.emailDomain?.message} hint={t('People with such an email may register themselves, and you activate them. Empty: only invited people join.')}>
            {(a11y) => (
              <input
                {...a11y}
                className="input"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t('company.lt')}
                {...register('emailDomain', { validate: (v) => v.trim() === '' || EMAIL_DOMAIN.test(v.trim().replace(/^@/, '')) || t('Only the part after @, for example company.lt.') })}
              />
            )}
          </Field>

          <h2 className="form-chapter">{t('Per diems')}</h2>
          <Field label={t('How much you pay for a day of a trip')} htmlFor="perDiemBasis" error={errors.perDiemBasis?.message}>
            {(a11y) => (
              <select {...a11y} className="input" {...register('perDiemBasis')}>
                <option value="Official">{t('The official rate')}</option>
                <option value="CollectiveAgreement">{t('Less, as our collective agreement says')}</option>
                <option value="CompanyPolicy">{t('Less for trips of 7 days and longer, as our rules say')}</option>
              </select>
            )}
          </Field>
          {basis !== 'Official' && (
            <Field label={t('Percent of the official rate')} htmlFor="perDiemPercent" required error={errors.perDiemPercent?.message} hint={t('The law allows from {{least}}% to 100%.', { least: least[basis] })}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input percent"
                  inputMode="numeric"
                  autoComplete="off"
                  {...register('perDiemPercent', { validate: (v) => (/^[0-9]{1,3}$/.test(v.trim()) && Number(v) >= least[basis] && Number(v) <= 100) || t('The law allows from {{least}}% to 100%.', { least: least[basis] }) })}
                />
              )}
            </Field>
          )}
          <div className="form-actions">
            <button type="submit" className="button button-main" disabled={save.isPending || !isDirty}>
              {save.isPending ? t('Saving…') : t('Save')}
            </button>
          </div>
        </form>
      </section>
      <BuyerPreview name={name} code={code} vatCode={vatCode} address={address} />
    </div>
  );
}
