import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api, unwrap } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { expenseFormQuery } from '@/api/queries';
import type { VendorOption } from '@/api/types';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { PlainField } from './FormFields';

/** A shop that is not in the list yet: its VAT number is printed on the receipt, and the public register knows the name. */
export function NewVendor({ onChosen, onCancel }: { onChosen: (vendor: VendorOption) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const { type } = useTheme();
  const styles = useStyles();
  const client = useQueryClient();
  const [code, setCode] = useState('');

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
      // The list of the form gets the vendor at once, without asking the server again
      client.setQueryData(expenseFormQuery().queryKey, (old) => (old === undefined || old.vendors.some((v) => v.id === vendor.id) ? old : { ...old, vendors: [...old.vendors, vendor] }));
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
    <View style={styles.group}>
      <PlainField
        label={t("Seller's VAT number")}
        value={code}
        onChange={(value) => {
          setCode(value);
          find.reset();
          add.reset();
        }}
        error={problem}
        hint={company ? undefined : t('It is printed on the receipt, e.g. LT100001234. The name comes from the public register of VAT payers.')}
        input={{ autoCapitalize: 'characters', autoFocus: true, maxLength: 20, returnKeyType: 'search', onSubmitEditing: search }}
      />
      {company && (
        <Text style={type.body} accessibilityLiveRegion="polite">
          <Text style={type.strong}>{company.name}</Text>
          {company.city ? `, ${company.city}` : ''}
        </Text>
      )}
      <View style={styles.actions}>
        {company ? (
          <Button title={t('Add and choose')} small busy={add.isPending} onPress={() => add.mutate(company.vatCode)} />
        ) : (
          <Button title={t('Find')} variant="second" small busy={find.isPending} disabled={code.trim() === ''} onPress={search} />
        )}
        <Button title={t('Back to the list')} variant="quiet" small onPress={onCancel} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  group: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
