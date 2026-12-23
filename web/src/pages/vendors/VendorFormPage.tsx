import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch, type SubmitHandler } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import { api, unwrap } from '../../api/client.ts';
import { ApiError, applyFieldErrors, errorMessage } from '../../api/errors.ts';
import { vendorQuery, vendorsQuery } from '../../api/queries.ts';
import type { Vendor, VendorRequest } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { VendorPreview } from '../../features/catalog/Previews.tsx';
import { categoryLabel, categoryValues } from '../../lib/labels.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';
import { parseId } from '../../lib/params.ts';
import { COMPANY_CODE, EU_VAT_CODE, FOREIGN_COMPANY_CODE, isLithuanianVat, VAT_CODE } from '../../lib/patterns.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// A new vendor and correcting one share this form. The VAT code tells the country: "LT" means Lithuanian
// rules (LT + 9 or 12 digits, a company code of 9 digits), other EU countries use the common EU format.

export function VendorFormPage() {
  // A wrong id is "not found" and not an empty form for a new vendor
  const { id: idParam } = useParams();
  const isEdit = idParam !== undefined;
  const id = isEdit ? parseId(idParam) : null;
  const query = useQuery({ ...vendorQuery(id ?? 0), enabled: id !== null });
  if (isEdit && id === null) return <NotFoundPage />;
  if (isEdit && query.isPending) return <Loading />;
  if (isEdit && query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  const vendor = isEdit ? query.data : undefined;
  // key: another vendor gets a new form
  return <VendorForm key={vendor?.id ?? 'new'} vendor={vendor} />;
}

const fieldNames = ['name', 'vatCode', 'companyCode', 'city', 'category'] as const;

/** Empty means "not a VAT payer". The server checks that the number is not used twice. */
function checkVatCode(value: string): string | true {
  const code = value.replaceAll(/\s/g, '').toUpperCase();
  if (code === '') return true;
  if (isLithuanianVat(code)) return VAT_CODE.test(code) || t('VAT number: LT and 9 or 12 digits.');
  return EU_VAT_CODE.test(code) || t('VAT number: two country letters and 2–12 letters or digits.');
}

function VendorForm({ vendor }: { vendor: Vendor | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Errors that belong to no field (e.g. "this VAT code already exists") are shown above the form
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // Errors appear after clicking the button, and later as soon as the field is corrected
  const {
    register,
    handleSubmit,
    control,
    setError,
    setValue,
    getValues,
    trigger,
    formState: { errors },
  } = useForm<VendorRequest>({
    defaultValues: vendor
      ? { name: vendor.name, vatCode: vendor.vatCode, companyCode: vendor.companyCode, city: vendor.city, category: vendor.category, isActive: vendor.isActive }
      : { name: '', vatCode: '', companyCode: '', city: '', category: 'Other', isActive: true },
    mode: 'onSubmit', reValidateMode: 'onChange',
  });

  // The rule for the company code depends on the country of the VAT code; until it is typed in, we take it for Lithuanian
  const [name, city, companyCode, vatInput] = useWatch({ control, name: ['name', 'city', 'companyCode', 'vatCode'] });
  const lithuanian = vatInput.trim() === '' || isLithuanianVat(vatInput);
  const backTo = vendor ? `/vendors/${vendor.id}` : '/vendors';

  const save = useMutation({
    mutationFn: (body: VendorRequest) =>
      vendor
        ? unwrap(api.PUT('/api/v1/vendors/{id}', { params: { path: { id: vendor.id } }, body }))
        : unwrap(api.POST('/api/v1/vendors', { body })),
    onSuccess: async (saved) => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: vendorsQuery().queryKey }), queryClient.invalidateQueries({ queryKey: ['vendor'] })]);
      void navigate(`/vendors/${saved.id}`, { state: { flash: vendor ? t('Changes saved.') : t('Vendor created.') } });
    },
    onError: (error) => {
      setFormErrors(error instanceof ApiError ? applyFieldErrors(error, setError, fieldNames) : []);
      if (!(error instanceof ApiError) || Object.keys(error.fieldErrors).length === 0) setFormErrors([errorMessage(error)]);
      scrollToFirstError(); // scroll to the error, so that the user sees it
    },
  });

  // The register knows the name and the city, so they do not have to be typed
  const find = useMutation({
    mutationFn: (vatCode: string) => unwrap(api.GET('/api/v1/vendor-registry/{vatCode}', { params: { path: { vatCode } } })),
    onSuccess: (found) => {
      setValue('vatCode', found.vatCode);
      if (found.existing || found.inactiveVendor) return; // this number is already ours
      if (found.name) setValue('name', found.name, { shouldValidate: true });
      if (found.city) setValue('city', found.city, { shouldValidate: true });
    },
  });
  async function fillIn() {
    if (await trigger('vatCode')) find.mutate(getValues('vatCode').trim());
  }

  const taken = find.data && (find.data.existing || find.data.inactiveVendor) && find.data.vatCode !== vendor?.vatCode;
  const vatProblem =
    errors.vatCode?.message ??
    (find.error
      ? errorMessage(find.error)
      : taken
        ? t('This vendor is already in the list: {{name}}.', { name: find.data?.name ?? '' })
        : find.data?.registration === 'NotRegistered'
          ? t('The register has no such VAT number. Check the digits.')
          : find.data?.registration === 'Unknown'
            ? t('The register does not answer now. Fill in the fields yourself.')
            : undefined);

  const submit: SubmitHandler<VendorRequest> = (values) => {
    // No spaces at the ends, codes in capitals (lt100… → LT100…)
    setFormErrors([]);
    save.mutate({
      ...values,
      name: values.name.trim(),
      city: values.city.trim(),
      vatCode: values.vatCode.replaceAll(/\s/g, '').toUpperCase(),
      companyCode: values.companyCode.trim().toUpperCase(),
    });
  };

  return (
    <>
      <BackLink to={backTo}>{vendor ? vendor.name : t('All vendors')}</BackLink>
      <PageHeader title={vendor ? t('Edit vendor') : t('New vendor')} subtitle={t('Fields marked * are required.')} />

      <div className="form-cols">
        <section className="form-page">
          {/* noValidate: our own errors next to the field */}
          <form noValidate onSubmit={handleSubmit(submit)}>
            {formErrors.length > 0 && (
              <Notice kind="danger" title={t('Could not save')}>
                {formErrors.join(' ')}
              </Notice>
            )}
            <div className="field">
              <label htmlFor="vatCode" className="field-label">
                {t('VAT number')}
              </label>
              <div className="new-vendor-row">
                <input
                  id="vatCode"
                  className="input upper mono"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={errors.vatCode !== undefined}
                  aria-describedby="vatCode-text"
                  {...register('vatCode', { validate: checkVatCode, onChange: () => find.reset() })}
                />
                <button type="button" className="button button-second" disabled={find.isPending || vatInput.trim() === ''} onClick={() => void fillIn()}>
                  {find.isPending ? t('Searching…') : t('Fill in from the register')}
                </button>
              </div>
              {vatProblem !== undefined ? (
                <p id="vatCode-text" className="field-error" role="alert">
                  {vatProblem}
                </p>
              ) : (
                <p id="vatCode-text" className="field-hint">
                  {find.data?.registration === 'Registered' ? t('The company is in the register of VAT payers.') : t('E.g. LT100001234 or EE102345619. Leave it empty if the vendor is not a VAT payer.')}
                </p>
              )}
            </div>

            <Field label={t('Name')} htmlFor="name" required error={errors.name?.message}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  autoComplete="organization"
                  {...register('name', {
                    validate: (v) => (v.trim().length >= 2 && v.trim().length <= 100) || t('The name must be 2 to 100 characters long.'),
                  })}
                />
              )}
            </Field>

            <Field
              label={t('Company code')}
              htmlFor="companyCode"
              error={errors.companyCode?.message}
              hint={lithuanian ? t('9 digits') : t('Register code of the foreign company (letters, digits, "-")')}
            >
              {(a11y) => (
                <input
                  {...a11y}
                  className="input mono"
                  inputMode={lithuanian ? 'numeric' : 'text'}
                  autoComplete="off"
                  {...register('companyCode', {
                    validate: (v, all) => {
                      const code = v.trim().toUpperCase();
                      if (code === '') return true; // printed on invoices but not on every receipt
                      if (all.vatCode.trim() === '' || isLithuanianVat(all.vatCode)) return COMPANY_CODE.test(code) || t('The company code has 9 digits.');
                      return FOREIGN_COMPANY_CODE.test(code) || t('The company code has 2–20 letters, digits or "-".');
                    },
                    // A new VAT code means checking the company code again
                    deps: ['vatCode'],
                  })}
                />
              )}
            </Field>

            <Field label={t('City')} htmlFor="city" required error={errors.city?.message}>
              {(a11y) => (
                <input
                  {...a11y}
                  className="input"
                  autoComplete="address-level2"
                  {...register('city', {
                    validate: (v) => (v.trim().length >= 2 && v.trim().length <= 50) || t('The city must be 2 to 50 characters long.'),
                  })}
                />
              )}
            </Field>

            <Field label={t('Category')} htmlFor="category" required hint={t('Category suggested when this vendor is chosen')}>
              {(a11y) => (
                <select {...a11y} className="input" {...register('category')}>
                  {categoryValues.map((value) => (
                    <option key={value} value={value}>
                      {categoryLabel(value)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            {/* An inactive vendor stays in old expenses but is not offered in new ones */}
            <label className="checkbox">
              <input type="checkbox" {...register('isActive')} /> {t('Active (offered for new expenses)')}
            </label>

            <div className="form-actions">
              {/* "Cancel" leads to a fixed address, not "back" */}
              <Link to={backTo} className="button button-quiet">
                {t('Cancel')}
              </Link>
              <button type="submit" className="button button-main" disabled={save.isPending}>
                {save.isPending ? t('Saving…') : t('Save')}
              </button>
            </div>
          </form>
        </section>
        <VendorPreview name={name} city={city} companyCode={companyCode} vatCode={vatInput} />
      </div>
    </>
  );
}
