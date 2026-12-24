import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { api, ensureOk, unwrap } from '../../api/client.ts';
import { vendorQuery } from '../../api/queries.ts';
import { errorMessage } from '../../api/errors.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { InactiveTag } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { ErrorNotice, Loading, Notice } from '../../components/Feedback.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { LinkedExpenses } from '../../features/catalog/LinkedExpenses.tsx';
import { formatDay } from '../../lib/format.ts';
import { categoryLabel } from '../../lib/labels.ts';
import { useIdParam } from '../../lib/params.ts';
import { showToast } from '../../lib/toast.ts';
import { NotFoundPage } from '../NotFoundPage.tsx';

// One vendor. A vendor used in expenses cannot be deleted, only made inactive (the server answers 409).
export function VendorDetailsPage() {
  const { t } = useTranslation();
  const id = useIdParam();
  const vendorId = id ?? 0;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ ...vendorQuery(vendorId), enabled: id !== null });

  // After a change the list and this page load new data
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['vendors'] }), queryClient.invalidateQueries({ queryKey: ['vendor'] })]);

  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE('/api/v1/vendors/{id}', { params: { path: { id: vendorId } } })),
    onSuccess: async () => {
      await refresh();
      void navigate('/vendors', { state: { flash: t('Vendor deleted.') } });
    },
  });

  const deactivate = useMutation({
    // PUT changes all fields, so the current data is sent with isActive = false
    mutationFn: () => {
      const v = query.data;
      if (!v) throw new Error(t('The vendor is not loaded.'));
      return unwrap(
        api.PUT('/api/v1/vendors/{id}', {
          params: { path: { id: vendorId } },
          body: { name: v.name, vatCode: v.vatCode, companyCode: v.companyCode, city: v.city, category: v.category, isActive: false },
        }),
      );
    },
    onSuccess: async () => {
      await refresh();
      void navigate(`/vendors/${vendorId}`, { state: { flash: t('Vendor deactivated.') } });
    },
  });

  // Companies leave the register of VAT payers, and then their VAT cannot be reclaimed any more
  const check = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/vendors/{id}/vat-check', { params: { path: { id: vendorId } } })),
    onSuccess: (checked) => {
      queryClient.setQueryData(vendorQuery(vendorId).queryKey, checked);
      showToast(checked.vatRegistered ? t('The vendor is a VAT payer.') : t('The vendor is not in the register of VAT payers.'), checked.vatRegistered ? undefined : 'danger');
    },
  });

  if (id === null) return <NotFoundPage />;
  if (query.isPending) return <Loading />;
  if (query.isError) {
    return 'status' in query.error && query.error.status === 404 ? <NotFoundPage /> : <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  }
  const vendor = query.data;
  const actionError = remove.error ?? deactivate.error ?? check.error;

  return (
    <>
      <BackLink to="/vendors">{t('All vendors')}</BackLink>

      <PageHeader
        title={vendor.name}
        subtitle={!vendor.isActive && <InactiveTag active={false} />}
        actions={
          <>
            <Link to={`/vendors/${vendor.id}/edit`} className="button button-second">
              {t('Edit')}
            </Link>
            {vendor.expenseCount === 0 ? (
              <ConfirmButton
                label={t('Delete')}
                question={t('Delete vendor "{{name}}"? This cannot be undone.', { name: vendor.name })}
                disabled={remove.isPending}
                onConfirm={() => remove.mutate()}
              />
            ) : (
              vendor.isActive && (
                <ConfirmButton
                  label={t('Deactivate')}
                  question={t('Deactivate vendor "{{name}}"? It has expenses, so it cannot be deleted. It will no longer be offered for new expenses.', { name: vendor.name })}
                  disabled={deactivate.isPending}
                  onConfirm={() => deactivate.mutate()}
                />
              )
            )}
          </>
        }
      />
      {actionError && (
        <Notice kind="danger" title={t('The action failed')}>
          {errorMessage(actionError)}
        </Notice>
      )}

      <div className="record">
        <section className="sheet record-sheet">
          <dl className="lines">
            <div>
              <dt>{t('VAT number')}</dt>
              <dd className={vendor.vatCode === '' ? undefined : 'mono'}>{vendor.vatCode || t('Not a VAT payer')}</dd>
            </div>
            {vendor.vatCode !== '' && (
              <div>
                <dt>{t('Register of VAT payers')}</dt>
                <dd>
                  {vendor.vatCheckedAt === null ? (
                    t('Not checked')
                  ) : (
                    <>
                      <span className={vendor.vatRegistered ? undefined : 'text-danger'}>{vendor.vatRegistered ? t('Registered') : t('Not registered')}</span>
                      {', '}
                      <span className="nowrap">{formatDay(vendor.vatCheckedAt)}</span>
                    </>
                  )}
                  <button type="button" className="link-button" disabled={check.isPending} onClick={() => check.mutate()}>
                    {check.isPending ? t('Checking…') : t('Check now')}
                  </button>
                </dd>
              </div>
            )}
            <div>
              <dt>{t('Company code')}</dt>
              <dd className="mono">{vendor.companyCode || '–'}</dd>
            </div>
            <div>
              <dt>{t('City')}</dt>
              <dd>{vendor.city}</dd>
            </div>
            <div>
              <dt>{t('Category')}</dt>
              <dd>{categoryLabel(vendor.category)}</dd>
            </div>
          </dl>
        </section>
        <section>
          <h2 className="record-title">
            {t('Expenses')} <span className="section-count">{vendor.expenseCount}</span>
          </h2>
          <LinkedExpenses by="vendorId" id={vendor.id} context="vendor" />
        </section>
      </div>
    </>
  );
}
