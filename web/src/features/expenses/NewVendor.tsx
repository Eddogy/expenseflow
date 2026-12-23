import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { expenseFormLookupsQuery } from '../../api/queries.ts';
import type { VendorOption } from '../../api/types.ts';

/**
 * A shop that is not in the list yet: its VAT number is printed on the receipt, and the public register knows the name.
 * It sits inside the expense form, so it is not a <form> of its own and Enter is handled here.
 */
export function NewVendor({ initialCode, onChosen, onCancel }: { initialCode: string; onChosen: (vendor: VendorOption) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const field = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(initialCode);
  useEffect(() => field.current?.focus(), []);

  const find = useMutation({
    mutationFn: (vatCode: string) => unwrap(api.GET('/api/v1/vendor-registry/{vatCode}', { params: { path: { vatCode } } })),
    // Already in our list: nothing to add, so it is simply chosen
    onSuccess: (found) => {
      if (found.existing) onChosen(found.existing);
    },
  });
  const add = useMutation({
    mutationFn: (vatCode: string) => unwrap(api.POST('/api/v1/vendor-registry', { body: { vatCode } })),
    onSuccess: (vendor) => {
      // The list of the form gets the vendor at once, without waiting for the server
      queryClient.setQueryData(expenseFormLookupsQuery().queryKey, (old) =>
        old === undefined || old.vendors.some((v) => v.id === vendor.id) ? old : { ...old, vendors: [...old.vendors, vendor] },
      );
      onChosen(vendor);
    },
  });

  const found = find.data;
  const error = find.error ?? add.error;
  const problem = error
    ? errorMessage(error)
    : found?.inactiveVendor
      ? t('This vendor is no longer used. Ask the accountant.')
      : found?.registration === 'NotRegistered'
        ? t('The register has no such VAT number. Check the digits.')
        : found?.registration === 'Unknown'
          ? t('The register of VAT payers does not answer now. Try again later or ask the accountant.')
          : found && found.name === null
            ? t('The register does not show the name of this company. Ask the accountant to add it.')
            : undefined;
  const company = found && !found.existing && problem === undefined ? found : undefined;

  function search() {
    if (code.trim() !== '' && !find.isPending) find.mutate(code.trim());
  }

  return (
    <div className="new-vendor">
      <label htmlFor="newVendorCode" className="field-label">
        {t("Seller's VAT number")}
      </label>
      <div className="new-vendor-row">
        <input
          id="newVendorCode"
          ref={field}
          className="input upper mono"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="characters"
          maxLength={20}
          aria-invalid={problem !== undefined}
          aria-describedby="newVendorCode-text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            find.reset();
            add.reset();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault(); // otherwise the whole expense would be submitted
              search();
            }
          }}
        />
        <button type="button" className="button button-second" disabled={find.isPending || code.trim() === ''} onClick={search}>
          {find.isPending ? t('Searching…') : t('Find')}
        </button>
      </div>
      {problem !== undefined ? (
        <p id="newVendorCode-text" className="field-error" role="alert">
          {problem}
        </p>
      ) : (
        !company && (
          <p id="newVendorCode-text" className="field-hint">
            {t('It is printed on the receipt, e.g. LT100001234. The name comes from the public register of VAT payers.')}
          </p>
        )
      )}
      {company && (
        <p className="new-vendor-found" role="status">
          <b>{company.name}</b>
          {company.city ? `, ${company.city}` : ''}
        </p>
      )}
      <div className="new-vendor-actions">
        {company && (
          <button type="button" className="button button-main button-small" disabled={add.isPending} onClick={() => add.mutate(company.vatCode)}>
            {t('Add and choose')}
          </button>
        )}
        <button type="button" className="link-button" onClick={onCancel}>
          {t('Back to the list')}
        </button>
      </div>
    </div>
  );
}
